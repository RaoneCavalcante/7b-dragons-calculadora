-- GERADO por tests/local/build_tests.sh (header + bodies/05_eta.sql) — edite o body.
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
select plan(9);
select tests.new_user('a'); select tests.new_user('b');

-- casos fixos da agenda antiga (2×/dia, 48 h), os mesmos de packages/contrib/test/fluxo.test.mjs com S2
update public.app_settings set sla_run_hours_utc = '{9,21}', sla_review_hours = 48;
select is(public.next_pipeline_run('2026-12-25T10:00:00Z'), '2026-12-25T21:00:00Z'::timestamptz, 'próxima execução no mesmo dia');
select is(public.next_pipeline_run('2026-12-25T21:00:00Z'), '2026-12-26T09:00:00Z'::timestamptz, 'às 21:00 em ponto → amanhã 09:00');
select is(public.compute_eta('recebido', '2026-12-25T10:00:00Z', 1), '2026-12-27T22:00:00Z'::timestamptz, '1º da fila');
select is(public.compute_eta('recebido', '2026-12-25T10:00:00Z', 41), '2026-12-28T10:00:00Z'::timestamptz, 'além da capacidade');
select is(public.compute_eta('aguardando_revisao', '2026-12-26T00:00:00Z', 1, '2026-12-25T21:00:00Z'),
          '2026-12-27T22:00:00Z'::timestamptz, 'aguardando revisão: janela restante');
-- volta à agenda em produção (hora em hora, 12 h) para o resto do arquivo
update public.app_settings set sla_run_hours_utc = '{0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23}', sla_review_hours = 12;

-- ETA gravado no insert = compute_eta(posição na fila)
select tests.login('a'); insert into public.submissions (kind) values ('item');
select tests.login('b'); insert into public.submissions (kind) values ('item');
select tests.reset();
select is((select array_agg(queue_position order by queue_position) from public.submissions), array[1, 2], 'posições na fila');
select is((select eta from public.submissions where user_id = tests.id('b')),
          public.compute_eta('recebido', now(), 2), 'ETA do insert = compute_eta');

-- recompute_queue: só service role; reordena a fila depois que A sai dela
select tests.login('a');
select throws_ok($$select public.recompute_queue()$$, '42501', null, 'usuário não recalcula a fila');
select tests.service();
update public.submissions set status = 'em_analise' where user_id = tests.id('a');
select public.recompute_queue();
select tests.reset();
select is((select queue_position from public.submissions where user_id = tests.id('b')), 1, 'B sobe para 1º após recompute');

select * from finish();
rollback;
