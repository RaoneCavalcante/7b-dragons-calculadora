begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
-- ── helpers de teste (somem no rollback) ──
create schema tests;
grant usage on schema tests to anon, authenticated, service_role;
create table tests.ids (k text primary key, v uuid);
grant all on tests.ids to anon, authenticated, service_role;
create function tests.id(p text) returns uuid language sql stable as $$ select v from tests.ids where k = p $$;
create function tests.new_user(p_key text, p_role public.user_role default 'user') returns uuid
language plpgsql as $$
declare u uuid := gen_random_uuid();
begin
  insert into auth.users (id, email, raw_user_meta_data)
    values (u, p_key || '@teste.invalid', jsonb_build_object('full_name', 'Teste ' || p_key));
  if p_role <> 'user' then update public.profiles set role = p_role where id = u; end if;
  insert into tests.ids values (p_key, u);
  return u;
end $$;
create function tests.login(p_key text) returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', json_build_object('sub', tests.id(p_key), 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.anon() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('role', 'anon', true);
end $$;
create function tests.service() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '{"role":"service_role"}', true);
  perform set_config('role', 'service_role', true);
end $$;
create function tests.reset() returns void language plpgsql as $$
begin
  perform set_config('role', 'postgres', true);
  perform set_config('request.jwt.claims', '', true);
end $$;
grant execute on all functions in schema tests to anon, authenticated, service_role;
-- ───────────────────────────────────────────
