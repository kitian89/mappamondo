-- Eliminazione account (GDPR). Eseguilo UNA volta nell'SQL Editor, dopo schema.sql.
-- L'utente collegato può cancellare solo se stesso. Cancellando l'utente di autenticazione,
-- a cascata spariscono profilo, esperienze, commenti, like, follow, segnalazioni, diari e voci.
-- Le foto nello Storage vengono rimosse dal sito prima di chiamare questa funzione
-- (Supabase non permette di cancellare i file di Storage con l'SQL).
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then
    raise exception 'NOT_AUTHENTICATED';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
