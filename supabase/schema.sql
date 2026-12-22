-- Ordine: schema.sql, delete_account.sql, social.sql, roles.sql, hardening.sql
-- =====================================================================
-- Mappamondo - database per Supabase (Postgres)
-- Come usarlo: Supabase -> SQL Editor -> New query -> incolla tutto -> Run.
-- E' scritto per poter essere rieseguito senza errori.
-- =====================================================================

-- ---------------------------------------------------------------- TABELLE

create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  username    text not null check (username ~ '^[A-Za-z0-9_.-]{3,20}$'),
  country     char(2) not null check (country ~ '^[A-Z]{2}$'),
  photo_url   text,
  role        text not null default 'user' check (role in ('user', 'moderator', 'admin')),
  over14      boolean not null default false check (over14),   -- solo la conferma, non la data di nascita
  created_at  timestamptz not null default now()
);
create unique index if not exists profiles_username_lc on public.profiles (lower(username));

create table if not exists public.experiences (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references public.profiles(id) on delete cascade,
  city_id          text not null check (char_length(city_id) between 2 and 60),
  rating           smallint not null check (rating between 1 and 5),
  trip_start       date,
  trip_end         date,
  story            text not null check (char_length(story) between 20 and 2000),
  places           jsonb not null default '[]'::jsonb check (jsonb_typeof(places) = 'array' and jsonb_array_length(places) <= 20),
  eat              jsonb not null default '[]'::jsonb check (jsonb_typeof(eat)    = 'array' and jsonb_array_length(eat)    <= 20),
  stay             jsonb not null default '[]'::jsonb check (jsonb_typeof(stay)   = 'array' and jsonb_array_length(stay)   <= 20),
  photos           jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 6),
  budget_amount    numeric(10,2) check (budget_amount is null or budget_amount >= 0),
  budget_currency  text check (budget_currency is null or budget_currency in ('€', '$', '£')),
  hidden           boolean not null default false,
  created_at       timestamptz not null default now(),
  check (trip_start is null or trip_end is null or trip_end >= trip_start)
);
create index if not exists experiences_city_idx    on public.experiences (city_id, created_at desc);
create index if not exists experiences_user_idx    on public.experiences (user_id, created_at desc);
create index if not exists experiences_created_idx on public.experiences (created_at desc);

create table if not exists public.comments (
  id             uuid primary key default gen_random_uuid(),
  experience_id  uuid not null references public.experiences(id) on delete cascade,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  parent_id      uuid references public.comments(id) on delete cascade,
  body           text not null check (char_length(body) between 1 and 600),
  hidden         boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists comments_exp_idx  on public.comments (experience_id, created_at);
create index if not exists comments_user_idx on public.comments (user_id);

create table if not exists public.likes (
  experience_id  uuid not null references public.experiences(id) on delete cascade,
  user_id        uuid not null references public.profiles(id) on delete cascade,
  created_at     timestamptz not null default now(),
  primary key (experience_id, user_id)
);

create table if not exists public.follows (
  follower_id  uuid not null references public.profiles(id) on delete cascade,
  followee_id  uuid not null references public.profiles(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (follower_id, followee_id),
  check (follower_id <> followee_id)
);
create index if not exists follows_followee_idx on public.follows (followee_id);

create table if not exists public.reports (
  id           uuid primary key default gen_random_uuid(),
  reporter_id  uuid not null references public.profiles(id) on delete cascade,
  target_type  text not null check (target_type in ('experience', 'comment', 'diary')),
  target_id    uuid not null,
  reason       text not null check (reason in ('spam', 'offensive', 'photo', 'false', 'other')),
  note         text check (note is null or char_length(note) <= 400),
  status       text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at   timestamptz not null default now(),
  unique (reporter_id, target_type, target_id)
);
create index if not exists reports_status_idx on public.reports (status, created_at desc);

-- Se avevi gia' eseguito la versione precedente dello script, queste due righe aggiungono i diari alle segnalazioni.
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check check (target_type in ('experience', 'comment', 'diary', 'diary_comment'));

-- ---------------------------------------------------------------- DIARI DI VIAGGIO

create table if not exists public.diaries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  title       text not null check (char_length(title) between 3 and 80),
  start_date  date not null,
  end_date    date,
  done        boolean not null default false,          -- "Termina il viaggio"
  cities      text[] not null default '{}' check (cardinality(cities) <= 12),
  summary     text check (summary is null or char_length(summary) <= 500),
  vis         text not null default 'public' check (vis in ('public', 'private')),
  cover_url   text,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now(),
  check (end_date is null or end_date >= start_date)
);
create index if not exists diaries_user_idx    on public.diaries (user_id, created_at desc);
create index if not exists diaries_created_idx on public.diaries (created_at desc);

create table if not exists public.diary_entries (
  id              uuid primary key default gen_random_uuid(),
  diary_id        uuid not null references public.diaries(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  entry_date      date not null,
  city_id         text,
  title           text check (title is null or char_length(title) <= 80),
  body            text not null check (char_length(body) between 10 and 4000),
  mood            text check (mood is null or char_length(mood) <= 8),
  places          jsonb not null default '[]'::jsonb check (jsonb_typeof(places) = 'array' and jsonb_array_length(places) <= 15),
  photos          jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 4),
  spent_amount    numeric(10,2) check (spent_amount is null or spent_amount >= 0),
  spent_currency  text check (spent_currency is null or spent_currency in ('€', '$', '£')),
  created_at      timestamptz not null default now()
);
create index if not exists entries_diary_idx on public.diary_entries (diary_id, entry_date);
create index if not exists entries_user_idx  on public.diary_entries (user_id, created_at desc);

create table if not exists public.diary_likes (
  diary_id    uuid not null references public.diaries(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (diary_id, user_id)
);

-- ---------------------------------------------------------------- FUNZIONI DI SUPPORTO

create or replace function public.is_moderator() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role in ('moderator', 'admin'));
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

-- ---------------------------------------------------------------- CONTROLLI (anti-spam e integrita')
-- Errori restituiti al sito: RATE_EXPERIENCES, RATE_COMMENTS, TOO_MANY_LINKS, BAD_PARENT,
-- FORBIDDEN_ROLE, USERNAME_LOCKED, FORBIDDEN_HIDDEN, IMMUTABLE_FIELD

create or replace function public.check_experience() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and
     (select count(*) from public.experiences where user_id = new.user_id and created_at > now() - interval '24 hours') >= 5 then
    raise exception 'RATE_EXPERIENCES';
  end if;
  if (select count(*) from regexp_matches(new.story, '(https?://|www\.)', 'gi')) > 2 then
    raise exception 'TOO_MANY_LINKS';
  end if;
  return new;
end $$;

create or replace function public.check_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and
     (select count(*) from public.comments where user_id = new.user_id and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'RATE_COMMENTS';
  end if;
  if (select count(*) from regexp_matches(new.body, '(https?://|www\.)', 'gi')) > 2 then
    raise exception 'TOO_MANY_LINKS';
  end if;
  if new.parent_id is not null and not exists (
       select 1 from public.comments p
       where p.id = new.parent_id and p.experience_id = new.experience_id and p.parent_id is null) then
    raise exception 'BAD_PARENT';
  end if;
  return new;
end $$;

-- Chi non e' moderatore non puo' nascondere/mostrare contenuti ne' cambiare autore o data.
create or replace function public.guard_content() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is distinct from old.user_id or new.created_at is distinct from old.created_at then
    raise exception 'IMMUTABLE_FIELD';
  end if;
  if new.hidden is distinct from old.hidden
     and auth.uid() is not null
     and coalesce(current_setting('app.auto_hide', true), '') <> '1'
     and not public.is_moderator() then
    raise exception 'FORBIDDEN_HIDDEN';
  end if;
  return new;
end $$;

-- Il ruolo lo cambia solo un admin (o tu dall'SQL Editor); il nome utente non si cambia.
create or replace function public.guard_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null then
    if new.role is distinct from old.role and not public.is_admin() then
      raise exception 'FORBIDDEN_ROLE';
    end if;
    if new.username is distinct from old.username then
      raise exception 'USERNAME_LOCKED';
    end if;
  end if;
  return new;
end $$;

-- Con 3 segnalazioni aperte da persone diverse il contenuto si nasconde da solo (un moderatore puo' ripristinarlo).
create or replace function public.auto_hide() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(distinct reporter_id) into n from public.reports
   where target_type = new.target_type and target_id = new.target_id and status = 'open';
  if n >= 3 then
    perform set_config('app.auto_hide', '1', true);
    if new.target_type = 'experience' then
      update public.experiences set hidden = true where id = new.target_id;
    elsif new.target_type = 'comment' then
      update public.comments set hidden = true where id = new.target_id;
    elsif new.target_type = 'diary_comment' then          -- tabella creata da social.sql
      update public.diary_comments set hidden = true where id = new.target_id;
    else
      update public.diaries set hidden = true where id = new.target_id;
    end if;
    perform set_config('app.auto_hide', '', true);
  end if;
  return new;
end $$;

-- Chi puo' leggere un diario: tutti se e' pubblico e non nascosto; l'autore sempre; i moderatori solo se e' pubblico.
create or replace function public.can_read_diary(d uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.diaries x
    where x.id = d and (
      (x.vis = 'public' and not x.hidden)
      or x.user_id = auth.uid()
      or (x.vis = 'public' and public.is_moderator())));
$$;

-- Errori aggiuntivi: RATE_DIARIES, RATE_ENTRIES
create or replace function public.check_diary() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and
     (select count(*) from public.diaries where user_id = new.user_id and created_at > now() - interval '24 hours') >= 3 then
    raise exception 'RATE_DIARIES';
  end if;
  if (select count(*) from regexp_matches(coalesce(new.summary, ''), '(https?://|www\.)', 'gi')) > 2 then
    raise exception 'TOO_MANY_LINKS';
  end if;
  return new;
end $$;

create or replace function public.check_diary_entry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and
     (select count(*) from public.diary_entries where user_id = new.user_id and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'RATE_ENTRIES';
  end if;
  if (select count(*) from regexp_matches(new.body, '(https?://|www\.)', 'gi')) > 2 then
    raise exception 'TOO_MANY_LINKS';
  end if;
  return new;
end $$;

create or replace function public.guard_entry() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.user_id is distinct from old.user_id or new.diary_id is distinct from old.diary_id or new.created_at is distinct from old.created_at then
    raise exception 'IMMUTABLE_FIELD';
  end if;
  return new;
end $$;

drop trigger if exists exp_check on public.experiences;
create trigger exp_check before insert on public.experiences for each row execute function public.check_experience();
drop trigger if exists com_check on public.comments;
create trigger com_check before insert on public.comments for each row execute function public.check_comment();
drop trigger if exists exp_guard on public.experiences;
create trigger exp_guard before update on public.experiences for each row execute function public.guard_content();
drop trigger if exists com_guard on public.comments;
create trigger com_guard before update on public.comments for each row execute function public.guard_content();
drop trigger if exists profile_guard on public.profiles;
create trigger profile_guard before update on public.profiles for each row execute function public.guard_profile();
drop trigger if exists reports_auto_hide on public.reports;
create trigger reports_auto_hide after insert on public.reports for each row execute function public.auto_hide();
drop trigger if exists diary_check on public.diaries;
create trigger diary_check before insert on public.diaries for each row execute function public.check_diary();
drop trigger if exists diary_guard on public.diaries;
create trigger diary_guard before update on public.diaries for each row execute function public.guard_content();
drop trigger if exists entry_check on public.diary_entries;
create trigger entry_check before insert on public.diary_entries for each row execute function public.check_diary_entry();
drop trigger if exists entry_guard on public.diary_entries;
create trigger entry_guard before update on public.diary_entries for each row execute function public.guard_entry();

-- ---------------------------------------------------------------- STATISTICHE (conteggi pubblici)

create or replace view public.experience_stats with (security_invoker = true) as
select e.id,
       (select count(*) from public.likes l where l.experience_id = e.id)::int as likes,
       (select count(*) from public.comments c where c.experience_id = e.id and not c.hidden)::int as comments
from public.experiences e;

create or replace view public.diary_stats with (security_invoker = true) as
select d.id,
       (select count(*) from public.diary_entries e where e.diary_id = d.id)::int as entries,
       coalesce((select sum(jsonb_array_length(e.photos)) from public.diary_entries e where e.diary_id = d.id), 0)::int as photos,
       (select count(*) from public.diary_likes l where l.diary_id = d.id)::int as likes,
       (select max(e.entry_date) from public.diary_entries e where e.diary_id = d.id) as last_entry
from public.diaries d;

-- ---------------------------------------------------------------- SICUREZZA A LIVELLO DI RIGA (RLS)

alter table public.profiles    enable row level security;
alter table public.experiences enable row level security;
alter table public.comments    enable row level security;
alter table public.likes       enable row level security;
alter table public.follows     enable row level security;
alter table public.reports     enable row level security;
alter table public.diaries       enable row level security;
alter table public.diary_entries enable row level security;
alter table public.diary_likes   enable row level security;

-- profili: li vedono tutti, ognuno crea e modifica solo il proprio
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (true);
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert to authenticated
  with check (id = auth.uid() and role = 'user');
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- esperienze: visibili se non nascoste (l'autore e i moderatori vedono anche le nascoste)
drop policy if exists exp_read on public.experiences;
create policy exp_read on public.experiences for select
  using (not hidden or user_id = auth.uid() or public.is_moderator());
drop policy if exists exp_insert on public.experiences;
create policy exp_insert on public.experiences for insert to authenticated
  with check (user_id = auth.uid() and hidden = false);
drop policy if exists exp_update on public.experiences;
create policy exp_update on public.experiences for update to authenticated
  using (user_id = auth.uid() or public.is_moderator())
  with check (user_id = auth.uid() or public.is_moderator());
drop policy if exists exp_delete on public.experiences;
create policy exp_delete on public.experiences for delete to authenticated
  using (user_id = auth.uid() or public.is_moderator());

-- commenti: stesse regole
drop policy if exists com_read on public.comments;
create policy com_read on public.comments for select
  using (not hidden or user_id = auth.uid() or public.is_moderator());
drop policy if exists com_insert on public.comments;
create policy com_insert on public.comments for insert to authenticated
  with check (user_id = auth.uid() and hidden = false);
drop policy if exists com_update on public.comments;
create policy com_update on public.comments for update to authenticated
  using (user_id = auth.uid() or public.is_moderator())
  with check (user_id = auth.uid() or public.is_moderator());
drop policy if exists com_delete on public.comments;
create policy com_delete on public.comments for delete to authenticated
  using (user_id = auth.uid() or public.is_moderator());

-- mi piace: tutti li contano, ognuno aggiunge/toglie i propri, non sulle proprie esperienze
drop policy if exists likes_read on public.likes;
create policy likes_read on public.likes for select using (true);
drop policy if exists likes_insert on public.likes;
create policy likes_insert on public.likes for insert to authenticated
  with check (user_id = auth.uid()
              and not exists (select 1 from public.experiences e where e.id = experience_id and e.user_id = auth.uid()));
drop policy if exists likes_delete on public.likes;
create policy likes_delete on public.likes for delete to authenticated using (user_id = auth.uid());

-- seguiti / follower
drop policy if exists follows_read on public.follows;
create policy follows_read on public.follows for select using (true);
drop policy if exists follows_insert on public.follows;
create policy follows_insert on public.follows for insert to authenticated with check (follower_id = auth.uid());
drop policy if exists follows_delete on public.follows;
create policy follows_delete on public.follows for delete to authenticated using (follower_id = auth.uid());

-- segnalazioni: le crea chi e' loggato; le leggono e gestiscono solo i moderatori (chi segnala vede le proprie)
drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid() and status = 'open');
drop policy if exists reports_read on public.reports;
create policy reports_read on public.reports for select using (reporter_id = auth.uid() or public.is_moderator());
drop policy if exists reports_update on public.reports;
create policy reports_update on public.reports for update to authenticated
  using (public.is_moderator()) with check (public.is_moderator());

-- diari: i pubblici li leggono tutti, quelli privati solo l'autore (nemmeno i moderatori)
drop policy if exists diaries_read on public.diaries;
create policy diaries_read on public.diaries for select
  using ((vis = 'public' and not hidden) or user_id = auth.uid() or (vis = 'public' and public.is_moderator()));
drop policy if exists diaries_insert on public.diaries;
create policy diaries_insert on public.diaries for insert to authenticated
  with check (user_id = auth.uid() and hidden = false);
drop policy if exists diaries_update on public.diaries;
create policy diaries_update on public.diaries for update to authenticated
  using (user_id = auth.uid() or (vis = 'public' and public.is_moderator()))
  with check (user_id = auth.uid() or (vis = 'public' and public.is_moderator()));
drop policy if exists diaries_delete on public.diaries;
create policy diaries_delete on public.diaries for delete to authenticated
  using (user_id = auth.uid() or (vis = 'public' and public.is_moderator()));

-- giorni del diario: si leggono se si puo' leggere il diario; li scrive e modifica solo l'autore
drop policy if exists entries_read on public.diary_entries;
create policy entries_read on public.diary_entries for select using (public.can_read_diary(diary_id));
drop policy if exists entries_insert on public.diary_entries;
create policy entries_insert on public.diary_entries for insert to authenticated
  with check (user_id = auth.uid()
              and exists (select 1 from public.diaries d where d.id = diary_id and d.user_id = auth.uid()));
drop policy if exists entries_update on public.diary_entries;
create policy entries_update on public.diary_entries for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists entries_delete on public.diary_entries;
create policy entries_delete on public.diary_entries for delete to authenticated using (user_id = auth.uid());

-- mi piace sui diari: non sui propri
drop policy if exists dlikes_read on public.diary_likes;
create policy dlikes_read on public.diary_likes for select using (public.can_read_diary(diary_id));
drop policy if exists dlikes_insert on public.diary_likes;
create policy dlikes_insert on public.diary_likes for insert to authenticated
  with check (user_id = auth.uid() and public.can_read_diary(diary_id)
              and not exists (select 1 from public.diaries d where d.id = diary_id and d.user_id = auth.uid()));
drop policy if exists dlikes_delete on public.diary_likes;
create policy dlikes_delete on public.diary_likes for delete to authenticated using (user_id = auth.uid());

-- ---------------------------------------------------------------- FOTO (Storage)
-- Cartelle per utente: avatars/<id utente>/... e photos/<id utente>/...
-- Limiti: avatar 0,5 MB, foto 2 MB, solo WebP/JPEG/PNG.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 524288,  array['image/webp', 'image/jpeg', 'image/png']),
  ('photos',  'photos',  true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists media_read on storage.objects;
-- i file si aprono comunque dal loro indirizzo pubblico; questa regola decide solo chi puo' ELENCARLI (ognuno i propri)
create policy media_read on storage.objects for select to authenticated
  using (bucket_id in ('avatars', 'photos') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_moderator()));
drop policy if exists media_insert_own on storage.objects;
create policy media_insert_own on storage.objects for insert to authenticated
  with check (bucket_id in ('avatars', 'photos') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists media_update_own on storage.objects;
create policy media_update_own on storage.objects for update to authenticated
  using (bucket_id in ('avatars', 'photos') and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists media_delete_own on storage.objects;
create policy media_delete_own on storage.objects for delete to authenticated
  using (bucket_id in ('avatars', 'photos') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_moderator()));

-- ---------------------------------------------------------------- DOPO IL TUO PRIMO ACCESSO
-- Registrati sul sito, poi esegui qui (sostituisci il nome utente) per diventare amministratore:
--   update public.profiles set role = 'admin' where username = 'IL_TUO_NOME_UTENTE';
-- Per nominare un moderatore:
--   update public.profiles set role = 'moderator' where username = 'NOME_UTENTE';
