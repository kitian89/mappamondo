-- Feed "Seguiti", notifiche e commenti sui diari.
-- Eseguilo UNA volta nell'SQL Editor, dopo schema.sql (si puo' rieseguire senza danni).
-- L'avviso "destructive" e' normale: ci sono solo "drop ... if exists" di trigger e regole che vengono ricreati.

-- ---------------------------------------------------------------- commenti sui diari
create table if not exists public.diary_comments (
  id          uuid primary key default gen_random_uuid(),
  diary_id    uuid not null references public.diaries(id) on delete cascade,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  parent_id   uuid references public.diary_comments(id) on delete cascade,
  body        text not null check (char_length(body) between 1 and 600),
  hidden      boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists dcomments_diary_idx on public.diary_comments (diary_id, created_at);
create index if not exists dcomments_user_idx  on public.diary_comments (user_id);

-- le segnalazioni accettano anche i commenti dei diari
alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('experience', 'comment', 'diary', 'diary_comment'));

-- nascondi in automatico dopo 3 segnalazioni (ora anche i commenti dei diari)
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
    elsif new.target_type = 'diary_comment' then
      update public.diary_comments set hidden = true where id = new.target_id;
    else
      update public.diaries set hidden = true where id = new.target_id;
    end if;
    perform set_config('app.auto_hide', '', true);
  end if;
  return new;
end $$;

-- limiti: 30 commenti ogni 24 ore, massimo 2 link, solo su diari pubblici e visibili
create or replace function public.check_diary_comment() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and
     (select count(*) from public.diary_comments where user_id = new.user_id and created_at > now() - interval '24 hours') >= 30 then
    raise exception 'RATE_COMMENTS';
  end if;
  if (select count(*) from regexp_matches(new.body, '(https?://|www\.)', 'gi')) > 2 then
    raise exception 'TOO_MANY_LINKS';
  end if;
  if not exists (select 1 from public.diaries d where d.id = new.diary_id and d.vis = 'public' and not d.hidden) then
    raise exception 'DIARY_CLOSED';
  end if;
  if new.parent_id is not null and not exists (
       select 1 from public.diary_comments p
       where p.id = new.parent_id and p.diary_id = new.diary_id and p.parent_id is null) then
    raise exception 'BAD_PARENT';
  end if;
  return new;
end $$;

drop trigger if exists dcom_check on public.diary_comments;
create trigger dcom_check before insert on public.diary_comments for each row execute function public.check_diary_comment();
drop trigger if exists dcom_guard on public.diary_comments;
create trigger dcom_guard before update on public.diary_comments for each row execute function public.guard_content();

alter table public.diary_comments enable row level security;
drop policy if exists dcom_read on public.diary_comments;
create policy dcom_read on public.diary_comments for select
  using (public.can_read_diary(diary_id) and (not hidden or user_id = auth.uid() or public.is_moderator()));
drop policy if exists dcom_insert on public.diary_comments;
create policy dcom_insert on public.diary_comments for insert to authenticated
  with check (user_id = auth.uid() and hidden = false and public.can_read_diary(diary_id));
drop policy if exists dcom_update on public.diary_comments;
create policy dcom_update on public.diary_comments for update to authenticated
  using (user_id = auth.uid() or public.is_moderator())
  with check (user_id = auth.uid() or public.is_moderator());
drop policy if exists dcom_delete on public.diary_comments;
create policy dcom_delete on public.diary_comments for delete to authenticated
  using (user_id = auth.uid() or public.is_moderator());

-- ---------------------------------------------------------------- notifiche
create table if not exists public.notifications (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles(id) on delete cascade,   -- chi la riceve
  actor_id       uuid not null references public.profiles(id) on delete cascade,   -- chi l'ha provocata
  kind           text not null check (kind in ('like', 'comment', 'reply', 'follow', 'diary_like', 'diary_comment', 'diary_reply')),
  experience_id  uuid references public.experiences(id) on delete cascade,
  diary_id       uuid references public.diaries(id) on delete cascade,
  read           boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;
drop policy if exists notif_read on public.notifications;
create policy notif_read on public.notifications for select to authenticated using (user_id = auth.uid());
drop policy if exists notif_update on public.notifications;
create policy notif_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists notif_delete on public.notifications;
create policy notif_delete on public.notifications for delete to authenticated using (user_id = auth.uid());
-- nessuna policy di insert: le notifiche le creano solo i trigger qui sotto.
-- E dell'aggiornamento si puo' cambiare solo la colonna "read".
revoke update on public.notifications from authenticated, anon;
grant update (read) on public.notifications to authenticated;

create or replace function public.push_notification(recipient uuid, actor uuid, k text, exp uuid, dia uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if recipient is null or actor is null or recipient = actor then return; end if;
  -- like e follow ripetuti (togli e rimetti) non generano notifiche doppie
  if k in ('like', 'follow', 'diary_like') and exists (
       select 1 from public.notifications n
        where n.user_id = recipient and n.actor_id = actor and n.kind = k
          and n.experience_id is not distinct from exp and n.diary_id is not distinct from dia) then
    return;
  end if;
  insert into public.notifications (user_id, actor_id, kind, experience_id, diary_id) values (recipient, actor, k, exp, dia);
end $$;
revoke all on function public.push_notification(uuid, uuid, text, uuid, uuid) from public, anon, authenticated;

create or replace function public.tg_notify_like() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.push_notification((select user_id from public.experiences where id = new.experience_id), new.user_id, 'like', new.experience_id, null);
  return new;
end $$;
drop trigger if exists notify_like on public.likes;
create trigger notify_like after insert on public.likes for each row execute function public.tg_notify_like();

create or replace function public.tg_notify_follow() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.push_notification(new.followee_id, new.follower_id, 'follow', null, null);
  return new;
end $$;
drop trigger if exists notify_follow on public.follows;
create trigger notify_follow after insert on public.follows for each row execute function public.tg_notify_follow();

create or replace function public.tg_notify_dlike() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform public.push_notification((select user_id from public.diaries where id = new.diary_id), new.user_id, 'diary_like', null, new.diary_id);
  return new;
end $$;
drop trigger if exists notify_dlike on public.diary_likes;
create trigger notify_dlike after insert on public.diary_likes for each row execute function public.tg_notify_dlike();

create or replace function public.tg_notify_comment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; pa uuid;
begin
  select user_id into owner from public.experiences where id = new.experience_id;
  perform public.push_notification(owner, new.user_id, 'comment', new.experience_id, null);
  if new.parent_id is not null then
    select user_id into pa from public.comments where id = new.parent_id;
    if pa is distinct from owner then
      perform public.push_notification(pa, new.user_id, 'reply', new.experience_id, null);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists notify_comment on public.comments;
create trigger notify_comment after insert on public.comments for each row execute function public.tg_notify_comment();

create or replace function public.tg_notify_dcomment() returns trigger
language plpgsql security definer set search_path = public as $$
declare owner uuid; pa uuid;
begin
  select user_id into owner from public.diaries where id = new.diary_id;
  perform public.push_notification(owner, new.user_id, 'diary_comment', null, new.diary_id);
  if new.parent_id is not null then
    select user_id into pa from public.diary_comments where id = new.parent_id;
    if pa is distinct from owner then
      perform public.push_notification(pa, new.user_id, 'diary_reply', null, new.diary_id);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists notify_dcomment on public.diary_comments;
create trigger notify_dcomment after insert on public.diary_comments for each row execute function public.tg_notify_dcomment();
