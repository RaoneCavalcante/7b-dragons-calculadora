-- GERADO por tests/local/build_tests.sh (header + bodies/04_rate_limit.sql) — edite o body.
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
select plan(5);
select tests.new_user('a'); select tests.new_user('b');
update public.app_settings set max_submissions_per_day = 3;

select tests.login('a');
select lives_ok($$insert into public.submissions (kind) select 'item' from generate_series(1, 3)$$, '3 envios dentro do limite');
select throws_ok($$insert into public.submissions (kind) values ('item')$$, 'P0001', 'limite de 3 envios por 24 h atingido', '4º envio em 24 h bloqueado');
select tests.login('b');
select lives_ok($$insert into public.submissions (kind) values ('item')$$, 'limite é por usuário');

-- envios com mais de 24 h não contam (janela móvel)
select tests.reset();
set local session_replication_role = replica;  -- só no teste: pula o trigger para envelhecer um envio
update public.submissions set created_at = now() - interval '25 hours'
  where user_id = tests.id('a') and id in (select id from public.submissions where user_id = tests.id('a') limit 1);
set local session_replication_role = origin;
select tests.login('a');
select lives_ok($$insert into public.submissions (kind) values ('item')$$, 'janela móvel de 24 h libera um envio');
select tests.reset();
select is((select max_submissions_per_day from public.app_settings), 3, 'limite configurável em app_settings');

select * from finish();
rollback;
