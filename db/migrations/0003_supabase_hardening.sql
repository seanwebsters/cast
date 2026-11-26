-- On Supabase, tables in the public schema are exposed through the auto-generated
-- REST/GraphQL APIs to the anon and authenticated roles. CAST never uses those
-- APIs (all access is server-side through cast_app), so remove every grant.
-- RLS would already return zero rows to them; this is defence in depth.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon, authenticated';
    execute 'revoke all on all sequences in schema public from anon, authenticated';
    execute 'alter default privileges in schema public revoke all on tables from anon, authenticated';
  end if;
end $$;
