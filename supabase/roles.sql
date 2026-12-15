-- Gestione del team (admin e moderatori) dalla pagina "Team" del sito.
-- Eseguilo UNA volta nell'SQL Editor, dopo gli altri file (si puo' rieseguire senza danni).
-- Il primo admin lo crei ancora a mano dall'SQL Editor (vedi SETUP-SUPABASE.md); poi gli admin gestiscono il team dal sito.

-- registro delle modifiche di ruolo (lo leggono solo gli admin; lo scrive solo la funzione qui sotto)
create table if not exists public.role_changes (
  id          uuid primary key default gen_random_uuid(),
  admin_id    uuid references public.profiles(id) on delete set null,
  target_id   uuid references public.profiles(id) on delete set null,
  old_role    text not null,
  new_role    text not null,
  created_at  timestamptz not null default now()
);
alter table public.role_changes enable row level security;
drop policy if exists rolelog_read on public.role_changes;
create policy rolelog_read on public.role_changes for select to authenticated using (public.is_admin());

-- Cambia il ruolo di un utente (per nome utente). Solo gli admin; non puoi cambiare il tuo ruolo.
create or replace function public.set_user_role(target text, new_role text) returns void
language plpgsql security definer set search_path = public as $$
declare tid uuid; cur text;
begin
  if not public.is_admin() then raise exception 'FORBIDDEN_ROLE'; end if;
  if new_role not in ('user', 'moderator', 'admin') then raise exception 'BAD_ROLE'; end if;
  select id, role into tid, cur from public.profiles where lower(username) = lower(trim(target));
  if tid is null then raise exception 'USER_NOT_FOUND'; end if;
  if tid = auth.uid() then raise exception 'SELF_CHANGE'; end if;
  if cur = new_role then return; end if;
  update public.profiles set role = new_role where id = tid;
  insert into public.role_changes (admin_id, target_id, old_role, new_role) values (auth.uid(), tid, cur, new_role);
end $$;
revoke all on function public.set_user_role(text, text) from public, anon;
grant execute on function public.set_user_role(text, text) to authenticated;
