-- GERADO por tests/local/build_tests.sh (header + bodies/06_api.sql) — edite o body.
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
select plan(11);
select tests.new_user('a'); select tests.new_user('b'); select tests.new_user('mod', 'moderator');
select tests.login('a'); insert into public.submissions (kind, notes) values ('item', 'nota de A');
select tests.login('b'); insert into public.submissions (kind) values ('ornament'), ('epithet');
select tests.reset(); insert into tests.ids select 'sa', id from public.submissions where user_id = tests.id('a');

select tests.login('a');
select is((select count(*)::int from public.my_submissions()), 1, 'my_submissions: só as minhas');
select is((public.submission_status(tests.id('sa')) ->> 'status'), 'recebido', 'submission_status do dono');
select is(jsonb_array_length(public.submission_status(tests.id('sa')) -> 'events'), 1, 'histórico no submission_status');
select throws_ok($$select * from public.moderation_queue()$$, '42501', null, 'usuário não vê a fila de moderação');

select tests.login('mod');
select is((select count(*)::int from public.moderation_queue()), 3, 'moderador vê a fila inteira');
select is((select display_name from public.moderation_queue() where id = tests.id('sa')), 'Teste a', 'fila mostra o nome do autor');

select tests.anon();
select throws_ok($$select * from public.my_submissions()$$, '42501', null, 'anon não chama my_submissions');
select is((public.public_stats() -> 'by_status' ->> 'recebido')::int, 3, 'public_stats conta por estado');
select ok(public.public_stats()::text !~ '[0-9a-f]{8}-[0-9a-f]{4}-', 'public_stats não expõe ids');
select ok(public.public_stats()::text !~ 'Teste', 'public_stats não expõe nomes');
select is((select (by_status ->> 'recebido')::int from public.public_stats_view), 3, 'view pública de estatísticas');

select * from finish();
rollback;
