-- Mappamondo - correzioni di sicurezza (revisione del 22 dicembre 2026).
-- Eseguilo UNA volta nell'SQL Editor, DOPO schema.sql, delete_account.sql, social.sql e roles.sql.
-- Si puo' rieseguire senza danni e non cancella nessun dato.
-- L'avviso "destructive" e' normale: ci sono solo "drop ... if exists" di trigger e regole che vengono ricreati.

-- ---------------------------------------------------------------- 1) elenco dei file
-- Prima chiunque, anche senza accesso, poteva ELENCARE tutti i file caricati (comprese le foto dei diari privati).
-- Ora ognuno elenca solo i propri. Le foto nelle pagine si vedono come prima.
drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects for select to authenticated
  using (bucket_id in ('avatars', 'photos') and ((storage.foldername(name))[1] = auth.uid()::text or public.is_moderator()));

-- ---------------------------------------------------------------- 2) modifiche ai contenuti
-- Un moderatore puo' nascondere o ripristinare, non riscrivere i testi degli altri.
-- L'autore non puo' spostare un commento altrove, e i limiti sui link valgono anche quando si modifica.
create or replace function public.guard_edit() returns trigger
language plpgsql security definer set search_path = public as $$
declare o jsonb := to_jsonb(old); n jsonb := to_jsonb(new); txt text;
begin
  if auth.uid() is null then return new; end if;
  if auth.uid() <> old.user_id and (n - 'hidden') <> (o - 'hidden') then
    raise exception 'FORBIDDEN_EDIT';
  end if;
  if (n -> 'experience_id') is distinct from (o -> 'experience_id')
     or (n -> 'diary_id') is distinct from (o -> 'diary_id')
     or (n -> 'parent_id') is distinct from (o -> 'parent_id') then
    raise exception 'IMMUTABLE_FIELD';
  end if;
  txt := coalesce(n ->> 'story', n ->> 'body', n ->> 'summary', '');
  if txt is distinct from coalesce(o ->> 'story', o ->> 'body', o ->> 'summary', '')
     and (select count(*) from regexp_matches(txt, '(https?://|www\.)', 'gi')) > 2 then
    raise exception 'TOO_MANY_LINKS';
  end if;
  return new;
end $$;

drop trigger if exists exp_edit on public.experiences;
create trigger exp_edit before update on public.experiences for each row execute function public.guard_edit();
drop trigger if exists com_edit on public.comments;
create trigger com_edit before update on public.comments for each row execute function public.guard_edit();
drop trigger if exists diary_edit on public.diaries;
create trigger diary_edit before update on public.diaries for each row execute function public.guard_edit();
drop trigger if exists entry_edit on public.diary_entries;
create trigger entry_edit before update on public.diary_entries for each row execute function public.guard_edit();
drop trigger if exists dcom_edit on public.diary_comments;
create trigger dcom_edit before update on public.diary_comments for each row execute function public.guard_edit();

-- ---------------------------------------------------------------- 3) forma dei dati
-- Con la chiave pubblica si puo' scrivere saltando il sito: qui si controlla che foto e liste abbiano la forma giusta
-- e che le foto siano davvero file caricati dall'autore (niente immagini esterne che tracciano i visitatori).
-- Se un giorno cambi progetto Supabase o usi un dominio tuo, aggiorna l'indirizzo qui sotto.
create or replace function public.media_base() returns text
language sql immutable set search_path = public as $$
  select 'https://mimtwavrbsvpgnvhqunu.supabase.co/storage/v1/object/public/'::text;
$$;

create or replace function public.media_ok(u text, bucket text, owner uuid) returns boolean
language sql immutable set search_path = public as $$
  select u is not null and char_length(u) <= 300
     and starts_with(u, public.media_base() || bucket || '/' || owner::text || '/')
     and u ~ '/[A-Za-z0-9-]+\.(webp|jpg|png)$';
$$;

create or replace function public.photos_ok(a jsonb, owner uuid) returns boolean
language plpgsql immutable set search_path = public as $$
declare x jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'array' then return false; end if;
  for x in select value from jsonb_array_elements(a) loop
    if jsonb_typeof(x) <> 'object' or jsonb_typeof(x -> 'u') is distinct from 'string'
       or not public.media_ok(x ->> 'u', 'photos', owner)
       or coalesce(jsonb_typeof(x -> 'c'), 'string') <> 'string' or char_length(coalesce(x ->> 'c', '')) > 120
       or (x - 'u' - 'c') <> '{}'::jsonb then return false; end if;
  end loop;
  return true;
end $$;

create or replace function public.rated_ok(a jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare x jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'array' then return false; end if;
  for x in select value from jsonb_array_elements(a) loop
    if jsonb_typeof(x) <> 'object' or jsonb_typeof(x -> 'n') is distinct from 'string' or char_length(x ->> 'n') not between 1 and 80
       or coalesce(x ->> 'r', '') !~ '^[1-5]$' or (x - 'n' - 'r') <> '{}'::jsonb then return false; end if;
  end loop;
  return true;
end $$;

create or replace function public.names_ok(a jsonb) returns boolean
language plpgsql immutable set search_path = public as $$
declare x jsonb;
begin
  if a is null or jsonb_typeof(a) <> 'array' then return false; end if;
  for x in select value from jsonb_array_elements(a) loop
    if jsonb_typeof(x) <> 'string' or char_length(x #>> '{}') not between 1 and 80 then return false; end if;
  end loop;
  return true;
end $$;

-- In modifica si controlla solo cio' che cambia: i contenuti gia' presenti non danno problemi.
create or replace function public.shape_experience() returns trigger
language plpgsql security definer set search_path = public as $$
declare ins boolean := (tg_op = 'INSERT');
begin
  if auth.uid() is null then return new; end if;
  if (ins or new.city_id is distinct from old.city_id) and new.city_id !~ '^[A-Za-z0-9_-]{2,60}$' then raise exception 'BAD_CONTENT'; end if;
  if (ins or new.photos is distinct from old.photos) and not public.photos_ok(new.photos, new.user_id) then raise exception 'BAD_CONTENT'; end if;
  if (ins or new.places is distinct from old.places) and not public.rated_ok(new.places) then raise exception 'BAD_CONTENT'; end if;
  if (ins or new.eat is distinct from old.eat) and not public.rated_ok(new.eat) then raise exception 'BAD_CONTENT'; end if;
  if (ins or new.stay is distinct from old.stay) and not public.rated_ok(new.stay) then raise exception 'BAD_CONTENT'; end if;
  return new;
end $$;
drop trigger if exists exp_shape on public.experiences;
create trigger exp_shape before insert or update on public.experiences for each row execute function public.shape_experience();

create or replace function public.shape_diary() returns trigger
language plpgsql security definer set search_path = public as $$
declare ins boolean := (tg_op = 'INSERT');
begin
  if auth.uid() is null then return new; end if;
  if (ins or new.cover_url is distinct from old.cover_url) and new.cover_url is not null
     and not public.media_ok(new.cover_url, 'photos', new.user_id) then raise exception 'BAD_CONTENT'; end if;
  if (ins or new.cities is distinct from old.cities)
     and exists (select 1 from unnest(new.cities) c where c is null or c !~ '^[A-Za-z0-9_-]{2,60}$') then raise exception 'BAD_CONTENT'; end if;
  return new;
end $$;
drop trigger if exists diary_shape on public.diaries;
create trigger diary_shape before insert or update on public.diaries for each row execute function public.shape_diary();

create or replace function public.shape_entry() returns trigger
language plpgsql security definer set search_path = public as $$
declare ins boolean := (tg_op = 'INSERT');
begin
  if auth.uid() is null then return new; end if;
  if (ins or new.city_id is distinct from old.city_id) and new.city_id is not null and new.city_id !~ '^[A-Za-z0-9_-]{2,60}$' then raise exception 'BAD_CONTENT'; end if;
  if (ins or new.photos is distinct from old.photos) and not public.photos_ok(new.photos, new.user_id) then raise exception 'BAD_CONTENT'; end if;
  if (ins or new.places is distinct from old.places) and not public.names_ok(new.places) then raise exception 'BAD_CONTENT'; end if;
  return new;
end $$;
drop trigger if exists entry_shape on public.diary_entries;
create trigger entry_shape before insert or update on public.diary_entries for each row execute function public.shape_entry();

-- foto profilo solo dal proprio spazio; nomi che sembrano ufficiali non disponibili a chi si registra
create or replace function public.shape_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare ins boolean := (tg_op = 'INSERT');
begin
  if auth.uid() is null then return new; end if;
  if (ins or new.photo_url is distinct from old.photo_url) and new.photo_url is not null
     and not public.media_ok(new.photo_url, 'avatars', new.id) then raise exception 'BAD_CONTENT'; end if;
  if ins and regexp_replace(lower(new.username), '[^a-z0-9]', '', 'g')
             ~ '^(admin|administrator|amministratore|moderator|moderatore|mod|staff|team|support|supporto|assistenza|official|ufficiale|system|root|mappamondo.*)$' then
    raise exception 'RESERVED_NAME';
  end if;
  return new;
end $$;
drop trigger if exists profile_shape on public.profiles;
create trigger profile_shape before insert or update on public.profiles for each row execute function public.shape_profile();

-- ---------------------------------------------------------------- 4) interazioni su contenuti nascosti, abuso delle segnalazioni
create or replace function public.check_target_visible() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not exists (
       select 1 from public.experiences e where e.id = new.experience_id and (not e.hidden or e.user_id = auth.uid() or public.is_moderator())) then
    raise exception 'NOT_AVAILABLE';
  end if;
  return new;
end $$;
drop trigger if exists com_visible on public.comments;
create trigger com_visible before insert on public.comments for each row execute function public.check_target_visible();
drop trigger if exists like_visible on public.likes;
create trigger like_visible before insert on public.likes for each row execute function public.check_target_visible();

drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert to authenticated with check (reporter_id = auth.uid() and status = 'open');

create or replace function public.check_report() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and
     (select count(*) from public.reports where reporter_id = new.reporter_id and created_at > now() - interval '24 hours') >= 20 then
    raise exception 'RATE_REPORTS';
  end if;
  return new;
end $$;
drop trigger if exists report_check on public.reports;
create trigger report_check before insert on public.reports for each row execute function public.check_report();

-- ---------------------------------------------------------------- 5) controllo finale: tutte le righe devono dire "ok"
select 'elenco file limitato' as controllo,
       case when exists (select 1 from pg_policies where schemaname = 'storage' and policyname = 'media_read' and roles = '{authenticated}') then 'ok' else 'DA CONTROLLARE' end as esito
union all
select 'altre regole che permettono di elencare i file',
       case when exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects' and cmd in ('SELECT', 'ALL') and policyname <> 'media_read') then 'DA CONTROLLARE' else 'ok' end
union all
select 'RLS attiva su tutte le tabelle',
       case when exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity) then 'DA CONTROLLARE' else 'ok' end
union all
select 'trigger di controllo presenti',
       case when (select count(*) from pg_trigger where not tgisinternal and tgname in ('exp_edit','com_edit','diary_edit','entry_edit','dcom_edit','exp_shape','diary_shape','entry_shape','profile_shape','com_visible','like_visible','report_check')) = 12 then 'ok' else 'DA CONTROLLARE' end
union all
select 'funzioni riservate non chiamabili da anonimi',
       case when has_function_privilege('anon', 'public.set_user_role(text,text)', 'execute')
              or has_function_privilege('anon', 'public.delete_my_account()', 'execute')
              or has_function_privilege('authenticated', 'public.push_notification(uuid,uuid,text,uuid,uuid)', 'execute') then 'DA CONTROLLARE' else 'ok' end;
