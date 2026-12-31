-- Mappamondo - seconda serie di correzioni di sicurezza (audit del 30 dicembre 2026).
-- Eseguilo UNA volta nell'SQL Editor, DOPO blocks.sql. Si puo' rieseguire e non cancella nessun contenuto.
-- L'avviso "destructive" e' normale: ci sono solo "drop ... if exists" di trigger e regole che vengono ricreati.

-- ---------------------------------------------------------------- 1) la data la decide il server
-- Con la chiave pubblica si poteva inviare created_at a piacere: una data vecchia aggirava i limiti giornalieri,
-- una data futura teneva un contenuto per sempre in cima agli elenchi.
create or replace function public.server_time() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then new.created_at := now(); end if;
  return new;
end $$;
do $$
declare tb text;
begin
  foreach tb in array array['profiles','experiences','comments','diaries','diary_entries','diary_comments','likes','diary_likes','follows','reports','blocks'] loop
    execute format('drop trigger if exists a0_time on public.%I', tb);
    execute format('create trigger a0_time before insert on public.%I for each row execute function public.server_time()', tb);
  end loop;
end $$;

-- ---------------------------------------------------------------- 2) l'identificativo non si cambia
-- Cambiando l'id di un proprio contenuto le segnalazioni ricevute restavano appese al vecchio id.
create or replace function public.fixed_id() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and new.id is distinct from old.id then raise exception 'IMMUTABLE_FIELD'; end if;
  return new;
end $$;
do $$
declare tb text;
begin
  foreach tb in array array['profiles','experiences','comments','diaries','diary_entries','diary_comments','reports'] loop
    execute format('drop trigger if exists a0_id on public.%I', tb);
    execute format('create trigger a0_id before update on public.%I for each row execute function public.fixed_id()', tb);
  end loop;
end $$;

-- ---------------------------------------------------------------- 3) limiti che non si azzerano cancellando
-- I limiti contavano solo i contenuti ancora presenti: pubblicare e cancellare a ripetizione li aggirava, e mi piace/follow non ne avevano.
-- Qui resta solo "chi, che tipo di azione, quando", per 24 ore. Le soglie sono larghe: chi usa il sito normalmente non le incontra.
create table if not exists public.rate_log (
  user_id  uuid not null references public.profiles(id) on delete cascade,
  kind     text not null,
  at       timestamptz not null default clock_timestamp()
);
create index if not exists rate_log_idx on public.rate_log (user_id, kind, at);
alter table public.rate_log enable row level security;           -- nessuna regola: non la legge nessuno dal sito
revoke all on public.rate_log from anon, authenticated;

create or replace function public.rate_limit() returns trigger   -- argomenti: tipo, massimo in 24 ore, errore
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(me::text || tg_argv[0], 0));      -- le richieste contemporanee si mettono in fila
  delete from public.rate_log where user_id = me and kind = tg_argv[0] and at < now() - interval '24 hours';
  if (select count(*) from public.rate_log where user_id = me and kind = tg_argv[0]) >= tg_argv[1]::int then
    raise exception '%', tg_argv[2];
  end if;
  insert into public.rate_log (user_id, kind) values (me, tg_argv[0]);
  return new;
end $$;
do $$
declare r record;
begin
  for r in select * from (values
      ('experiences', 'exp', 12, 'RATE_EXPERIENCES'), ('comments', 'com', 60, 'RATE_COMMENTS'), ('diary_comments', 'com', 60, 'RATE_COMMENTS'),
      ('diaries', 'dia', 8, 'RATE_DIARIES'), ('diary_entries', 'ent', 80, 'RATE_ENTRIES'), ('reports', 'rep', 20, 'RATE_REPORTS'),
      ('likes', 'like', 300, 'RATE_ACTIONS'), ('diary_likes', 'like', 300, 'RATE_ACTIONS'), ('follows', 'fol', 150, 'RATE_ACTIONS'), ('blocks', 'blk', 100, 'RATE_ACTIONS')
    ) v(tb, kind, mx, err) loop
    execute format('drop trigger if exists z_rate on public.%I', r.tb);
    execute format('create trigger z_rate before insert on public.%I for each row execute function public.rate_limit(%L, %L, %L)', r.tb, r.kind, r.mx, r.err);
  end loop;
end $$;

-- ---------------------------------------------------------------- 4) file
-- Caricava file chiunque avesse fatto l'accesso, anche senza essersi iscritto, e senza un tetto: un solo account poteva riempire lo spazio.
create or replace function public.can_upload() returns boolean
language sql stable security definer set search_path = public, storage as $$
  select auth.uid() is not null
     and exists (select 1 from public.profiles where id = auth.uid())
     and not public.is_suspended(auth.uid())
     and (select count(*) < 600 and coalesce(sum((metadata ->> 'size')::bigint), 0) < 200 * 1024 * 1024
            from storage.objects where bucket_id in ('avatars', 'photos') and name like auth.uid()::text || '/%');
$$;
revoke all on function public.can_upload() from public, anon;
grant execute on function public.can_upload() to authenticated;
drop policy if exists media_not_suspended on storage.objects;
create policy media_not_suspended on storage.objects as restrictive for insert to authenticated with check (public.can_upload());
-- chi e' sospeso poteva ancora SOSTITUIRE una propria foto gia' pubblicata
drop policy if exists media_not_suspended_upd on storage.objects;
create policy media_not_suspended_upd on storage.objects as restrictive for update to authenticated using (not public.am_suspended()) with check (not public.am_suspended());

-- indirizzi delle foto: esattamente "cartella dell'autore / nome file", senza sottocartelle, "../" o parametri
create or replace function public.media_ok(u text, bucket text, owner uuid) returns boolean
language sql immutable set search_path = public as $$
  select u is not null and char_length(u) <= 300
     and starts_with(u, public.media_base() || bucket || '/' || owner::text || '/')
     and substr(u, char_length(public.media_base() || bucket || '/' || owner::text || '/') + 1) ~ '^[A-Za-z0-9-]+\.(webp|jpg|png)$';
$$;

-- ---------------------------------------------------------------- 5) permessi minimi
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
revoke insert, update, delete on all tables in schema public from anon;      -- senza accesso si legge soltanto
revoke insert, update, delete on public.experience_stats, public.diary_stats from authenticated;
revoke update on public.reports from authenticated;                          -- un moderatore cambia lo stato, non il contenuto di una segnalazione
grant update (status) on public.reports to authenticated;

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------- 6) controllo finale: tutte le righe devono dire "ok"
select 'data decisa dal server' as controllo,
       case when (select count(*) from pg_trigger where tgname = 'a0_time' and not tgisinternal) = 11 then 'ok' else 'DA CONTROLLARE' end as esito
union all select 'identificativi non modificabili',
       case when (select count(*) from pg_trigger where tgname = 'a0_id' and not tgisinternal) = 7 then 'ok' else 'DA CONTROLLARE' end
union all select 'limiti giornalieri',
       case when (select count(*) from pg_trigger where tgname = 'z_rate' and not tgisinternal) = 10 then 'ok' else 'DA CONTROLLARE' end
union all select 'regole sui file',
       case when (select count(*) from pg_policies where schemaname = 'storage' and policyname in ('media_not_suspended', 'media_not_suspended_upd') and permissive = 'RESTRICTIVE') = 2 then 'ok' else 'DA CONTROLLARE' end
union all select 'RLS attiva su tutte le tabelle',
       case when exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity) then 'DA CONTROLLARE' else 'ok' end
union all select 'chi non ha fatto l''accesso puo'' solo leggere',
       case when exists (select 1 from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon' and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')) then 'DA CONTROLLARE' else 'ok' end
union all select 'funzioni con percorso fisso',
       case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.prosecdef and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')) then 'DA CONTROLLARE' else 'ok' end;
