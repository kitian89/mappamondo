-- Mappamondo - blocco tra utenti e sospensione degli account.
-- Eseguilo UNA volta nell'SQL Editor, DOPO hardening.sql. Si puo' rieseguire senza danni e non cancella nessun contenuto.
-- L'avviso "destructive" e' normale: ci sono solo "drop ... if exists" di trigger e regole che vengono ricreati.

-- ---------------------------------------------------------------- 1) BLOCCHI TRA UTENTI
create table if not exists public.blocks (
  blocker_id  uuid not null references public.profiles(id) on delete cascade,
  blocked_id  uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);
alter table public.blocks enable row level security;
-- ognuno vede e gestisce solo i propri blocchi: chi e' bloccato non puo' scoprirlo da qui
drop policy if exists blocks_read on public.blocks;
create policy blocks_read on public.blocks for select to authenticated using (blocker_id = auth.uid());
drop policy if exists blocks_insert on public.blocks;
create policy blocks_insert on public.blocks for insert to authenticated with check (blocker_id = auth.uid());
drop policy if exists blocks_delete on public.blocks;
create policy blocks_delete on public.blocks for delete to authenticated using (blocker_id = auth.uid());

create or replace function public.blocked_between(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.blocks where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a));
$$;
revoke all on function public.blocked_between(uuid, uuid) from public, anon, authenticated;

-- quando blocchi qualcuno: non vi seguite piu' e spariscono le notifiche tra voi due
create or replace function public.after_block() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.follows where (follower_id = new.blocker_id and followee_id = new.blocked_id) or (follower_id = new.blocked_id and followee_id = new.blocker_id);
  delete from public.notifications where (user_id = new.blocker_id and actor_id = new.blocked_id) or (user_id = new.blocked_id and actor_id = new.blocker_id);
  return new;
end $$;
drop trigger if exists block_after on public.blocks;
create trigger block_after after insert on public.blocks for each row execute function public.after_block();

-- ---------------------------------------------------------------- 2) SOSPENSIONI
create table if not exists public.suspensions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references public.profiles(id) on delete set null,
  by_id        uuid references public.profiles(id) on delete set null,
  reason       text not null check (char_length(reason) between 3 and 300),
  until        timestamptz,                         -- vuoto = senza scadenza
  hid_content  boolean not null default false,
  created_at   timestamptz not null default now(),
  lifted_at    timestamptz,
  lifted_by    uuid references public.profiles(id) on delete set null
);
create index if not exists suspensions_user_idx on public.suspensions (user_id, created_at desc);
alter table public.suspensions enable row level security;
-- la leggono l'interessato (vede motivo e scadenza) e i moderatori; la scrivono solo le funzioni qui sotto
drop policy if exists suspensions_read on public.suspensions;
create policy suspensions_read on public.suspensions for select to authenticated using (user_id = auth.uid() or public.is_moderator());
revoke insert, update, delete on public.suspensions from anon, authenticated;

-- impronta (non leggibile) dell'email: evita che chi e' sospeso cancelli l'account e si iscriva di nuovo.
-- Nessuna regola di lettura: non la vede nessuno, nemmeno gli admin dal sito.
create table if not exists public.suspended_identities (
  email_hash  text primary key,
  until       timestamptz
);
alter table public.suspended_identities enable row level security;
revoke all on public.suspended_identities from anon, authenticated;

create or replace function public.email_hash(uid uuid) returns text
language sql stable security definer set search_path = public, auth as $$
  select encode(sha256(convert_to(lower(trim(email)), 'UTF8')), 'hex') from auth.users where id = uid and email is not null;
$$;
revoke all on function public.email_hash(uuid) from public, anon, authenticated;

create or replace function public.is_suspended(uid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.suspensions where user_id = uid and lifted_at is null and (until is null or until > now()));
$$;
revoke all on function public.is_suspended(uuid) from public, anon, authenticated;

create or replace function public.am_suspended() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_suspended(auth.uid());
$$;

-- days vuoto = senza scadenza. Un moderatore sospende gli utenti; un admin anche i moderatori (che perdono il ruolo).
create or replace function public.suspend_user(target text, days int, reason text, hide_content boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare tid uuid; trole text; u timestamptz; h text;
begin
  if not public.is_moderator() then raise exception 'FORBIDDEN'; end if;
  select id, role into tid, trole from public.profiles where lower(username) = lower(trim(target));
  if tid is null then raise exception 'USER_NOT_FOUND'; end if;
  if tid = auth.uid() then raise exception 'SELF_CHANGE'; end if;
  if trole = 'admin' or (trole = 'moderator' and not public.is_admin()) then raise exception 'FORBIDDEN'; end if;
  if days is not null and days not between 1 and 3650 then raise exception 'BAD_DAYS'; end if;
  if char_length(trim(coalesce(reason, ''))) not between 3 and 300 then raise exception 'BAD_REASON'; end if;
  u := case when days is null then null else now() + make_interval(days => days) end;
  if trole = 'moderator' then
    update public.profiles set role = 'user' where id = tid;
    insert into public.role_changes (admin_id, target_id, old_role, new_role) values (auth.uid(), tid, 'moderator', 'user');
  end if;
  update public.suspensions set lifted_at = now(), lifted_by = auth.uid()
   where user_id = tid and lifted_at is null and (until is null or until > now());         -- una nuova sostituisce quella in corso
  insert into public.suspensions (user_id, by_id, reason, until, hid_content)
  values (tid, auth.uid(), trim(suspend_user.reason), u, coalesce(hide_content, false));
  h := public.email_hash(tid);
  if h is not null then
    insert into public.suspended_identities (email_hash, until) values (h, u) on conflict (email_hash) do update set until = excluded.until;
  end if;
  if coalesce(hide_content, false) then
    update public.experiences set hidden = true where user_id = tid and not hidden;
    update public.comments set hidden = true where user_id = tid and not hidden;
    update public.diaries set hidden = true where user_id = tid and not hidden and vis = 'public';      -- i diari privati non si toccano
    update public.diary_comments set hidden = true where user_id = tid and not hidden;
  end if;
end $$;
revoke all on function public.suspend_user(text, int, text, boolean) from public, anon;
grant execute on function public.suspend_user(text, int, text, boolean) to authenticated;

create or replace function public.unsuspend_user(target text) returns void
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  if not public.is_moderator() then raise exception 'FORBIDDEN'; end if;
  select id into tid from public.profiles where lower(username) = lower(trim(target));
  if tid is null then raise exception 'USER_NOT_FOUND'; end if;
  if tid = auth.uid() then raise exception 'SELF_CHANGE'; end if;
  update public.suspensions set lifted_at = now(), lifted_by = auth.uid()
   where user_id = tid and lifted_at is null and (until is null or until > now());
  delete from public.suspended_identities where email_hash = public.email_hash(tid);
end $$;
revoke all on function public.unsuspend_user(text) from public, anon;
grant execute on function public.unsuspend_user(text) to authenticated;

-- ---------------------------------------------------------------- 3) CONTROLLI
-- Errori restituiti al sito: SUSPENDED, BLOCKED
-- Chi e' sospeso puo' leggere, scaricare i propri dati, cancellare i propri contenuti e l'account: non puo' pubblicare o modificare.
create or replace function public.stop_suspended() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and public.is_suspended(auth.uid()) then raise exception 'SUSPENDED'; end if;
  return new;
end $$;

do $$
declare tb text;
begin
  foreach tb in array array['experiences', 'comments', 'diaries', 'diary_entries', 'diary_comments'] loop
    execute format('drop trigger if exists a_suspended on public.%I', tb);
    execute format('create trigger a_suspended before insert or update on public.%I for each row execute function public.stop_suspended()', tb);
  end loop;
  foreach tb in array array['likes', 'diary_likes', 'follows', 'reports'] loop
    execute format('drop trigger if exists a_suspended on public.%I', tb);
    execute format('create trigger a_suspended before insert on public.%I for each row execute function public.stop_suspended()', tb);
  end loop;
end $$;

create or replace function public.suspended_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if;
  if public.is_suspended(auth.uid()) then raise exception 'SUSPENDED'; end if;
  if tg_op = 'INSERT' then
    delete from public.suspended_identities where until is not null and until <= now();                  -- pulizia di quelle scadute
    if exists (select 1 from public.suspended_identities where email_hash = public.email_hash(new.id)) then raise exception 'SUSPENDED'; end if;
  elsif new.role <> 'user' and new.role is distinct from old.role and public.is_suspended(new.id) then
    raise exception 'TARGET_SUSPENDED';
  end if;
  return new;
end $$;
drop trigger if exists a_suspended on public.profiles;
create trigger a_suspended before insert or update on public.profiles for each row execute function public.suspended_profile();

-- niente caricamento di file per chi e' sospeso
drop policy if exists media_not_suspended on storage.objects;
create policy media_not_suspended on storage.objects as restrictive for insert to authenticated with check (not public.am_suspended());

-- tra persone bloccate: niente commenti, risposte, mi piace e follow (in entrambe le direzioni)
create or replace function public.stop_blocked() returns trigger
language plpgsql security definer set search_path = public as $$
declare n jsonb := to_jsonb(new); me uuid := auth.uid(); o1 uuid; o2 uuid;
begin
  if me is null then return new; end if;
  if tg_table_name = 'follows' then
    o1 := new.followee_id;
  elsif tg_table_name in ('comments', 'likes') then
    select user_id into o1 from public.experiences where id = (n ->> 'experience_id')::uuid;
  else
    select user_id into o1 from public.diaries where id = (n ->> 'diary_id')::uuid;
  end if;
  if n ->> 'parent_id' is not null then
    if tg_table_name = 'comments' then select user_id into o2 from public.comments where id = (n ->> 'parent_id')::uuid;
    else select user_id into o2 from public.diary_comments where id = (n ->> 'parent_id')::uuid; end if;
  end if;
  if public.blocked_between(me, o1) or public.blocked_between(me, o2) then raise exception 'BLOCKED'; end if;
  return new;
end $$;
do $$
declare tb text;
begin
  foreach tb in array array['follows', 'comments', 'likes', 'diary_comments', 'diary_likes'] loop
    execute format('drop trigger if exists b_blocked on public.%I', tb);
    execute format('create trigger b_blocked before insert on public.%I for each row execute function public.stop_blocked()', tb);
  end loop;
end $$;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------- 4) controllo finale: tutte le righe devono dire "ok"
select 'tabelle protette' as controllo,
       case when (select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname in ('blocks', 'suspensions', 'suspended_identities') and c.relrowsecurity) = 3 then 'ok' else 'DA CONTROLLARE' end as esito
union all
select 'controllo sospesi su tutte le tabelle',
       case when (select count(*) from pg_trigger where not tgisinternal and tgname = 'a_suspended') = 10 then 'ok' else 'DA CONTROLLARE' end
union all
select 'controllo blocchi su tutte le tabelle',
       case when (select count(*) from pg_trigger where not tgisinternal and tgname = 'b_blocked') = 5 then 'ok' else 'DA CONTROLLARE' end
union all
select 'funzioni interne non chiamabili dal sito',
       case when has_function_privilege('authenticated', 'public.blocked_between(uuid,uuid)', 'execute')
              or has_function_privilege('authenticated', 'public.email_hash(uuid)', 'execute')
              or has_function_privilege('authenticated', 'public.is_suspended(uuid)', 'execute')
              or has_function_privilege('anon', 'public.suspend_user(text,int,text,boolean)', 'execute')
              or has_function_privilege('anon', 'public.unsuspend_user(text)', 'execute') then 'DA CONTROLLARE' else 'ok' end
union all
select 'caricamento file vietato ai sospesi',
       case when exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'media_not_suspended' and permissive = 'RESTRICTIVE') then 'ok' else 'DA CONTROLLARE' end;
