-- GERADO por tests/local/build_tests.sh (header + bodies/03_transitions.sql) — edite o body.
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
select plan(31);
select tests.new_user('a'); select tests.new_user('b'); select tests.new_user('mod', 'moderator');

select tests.login('a');
insert into public.submissions (kind) values ('item'), ('set'), ('pet');
select tests.reset();
insert into tests.ids select 's' || row_number() over (order by kind), id from public.submissions;  -- s1=item s2=set s3=pet

-- usuário
select tests.login('a');
select throws_ok($$update public.submissions set status = 'em_analise' where id = tests.id('s1')$$, '42501', null, 'usuário não inicia análise');
select throws_ok($$update public.submissions set status = 'publicado' where id = tests.id('s1')$$, '42501', null, 'usuário não publica');
select lives_ok($$update public.submissions set notes = 'corrigindo nota' where id = tests.id('s1')$$, 'autor edita nota em recebido');
select is(public.cancel_submission(tests.id('s3')), 'cancelado'::public.submission_status, 'autor cancela em recebido');
select is((select eta from public.submissions where id = tests.id('s3')), null, 'cancelado não tem ETA');
select throws_ok($$update public.submissions set status = 'recebido' where id = tests.id('s3')$$, '42501', null, 'cancelado é final');
select tests.login('b');
select throws_ok($$select public.cancel_submission(tests.id('s1'))$$, 'P0002', null, 'B não cancela a de A');

-- moderador
select tests.login('mod');
select throws_ok($$update public.submissions set status = 'em_analise' where id = tests.id('s1')$$, '42501', null, 'moderador não inicia análise (é do pipeline)');
select throws_ok($$update public.submissions set status = 'cancelado' where id = tests.id('s1')$$, '42501', null, 'moderador não cancela envio alheio');
select throws_ok($$update public.submissions set notes = 'x' where id = tests.id('s1')$$, '42501', null, 'moderador não edita nota alheia');

-- pipeline (service role)
select tests.service();
select lives_ok($$update public.submissions set status = 'em_analise' where id in (tests.id('s1'), tests.id('s2'))$$, 'pipeline: recebido → em_analise');
select lives_ok($$update public.submissions set status = 'aguardando_revisao', pr_url = 'https://github.com/x/y/pull/1' where id = tests.id('s1')$$, 'pipeline: → aguardando_revisao');
select isnt((select analyzed_at from public.submissions where id = tests.id('s1')), null, 'analyzed_at preenchido');
select is((select eta from public.submissions where id = tests.id('s1')),
          public.compute_eta('aguardando_revisao', now(), 1, now()), 'ETA recalculado na transição');
select throws_ok($$update public.submissions set status = 'publicado' where id = tests.id('s2')$$, '42501', null, 'pipeline: em_analise → publicado proibido');
select lives_ok($$update public.submissions set status = 'recebido' where id = tests.id('s2')$$, 'pipeline: falha devolve a recebido');

select tests.login('a');
select throws_ok($$select public.cancel_submission(tests.id('s1'))$$, '42501', null, 'autor não cancela depois da análise');

-- moderação
select tests.login('mod');
select throws_ok($$select public.moderate_submission(tests.id('s1'), 'recusado')$$, '23514', null, 'recusa exige motivo');
select throws_ok($$select public.moderate_submission(tests.id('s2'), 'aprovado')$$, '42501', null, 'moderador não aprova o que não foi analisado');
select throws_ok($$select public.moderate_submission(tests.id('s1'), 'publicado')$$, '42501', null, 'moderador NÃO publica (só o pós-deploy)');
select is(public.moderate_submission(tests.id('s1'), 'aprovado', p_note => 'valores conferidos'), 'aprovado'::public.submission_status, 'moderador aprova');
select is((select status_note from public.submissions where id = tests.id('s1')), 'valores conferidos', 'nota da aprovação vai para status_note');
select is((select published_at from public.submissions where id = tests.id('s1')), null, 'aprovado ainda não tem published_at');
select tests.service();
select lives_ok($$update public.submissions set status = 'publicado', published_item_id = 'cm_x', published_item_name = 'X' where id = tests.id('s1')$$, 'pipeline (pós-deploy): aprovado → publicado');
select isnt((select published_at from public.submissions where id = tests.id('s1')), null, 'published_at preenchido');
select is((select status_note from public.submissions where id = tests.id('s1')), null, 'status_note antiga some na transição');
select tests.login('mod');
select throws_ok($$select public.moderate_submission(tests.id('s1'), 'em_analise')$$, '42501', null, 'publicado é final');
-- moderador não aprova o próprio envio
select tests.login('mod'); insert into public.submissions (kind) values ('item');
select tests.reset(); insert into tests.ids select 'smod', id from public.submissions where user_id = tests.id('mod');
select tests.service(); update public.submissions set status = 'em_analise' where id = tests.id('smod');
update public.submissions set status = 'aguardando_revisao' where id = tests.id('smod');
select tests.login('mod');
select throws_ok($$select public.moderate_submission(tests.id('smod'), 'aprovado')$$, '42501', null, 'moderador não aprova o próprio envio');

-- auditoria
select tests.reset();
select results_eq(
  $$select from_status::text, to_status::text, actor_kind from public.submission_events where submission_id = tests.id('s1') order by id$$,
  $$values (null::text, 'recebido'::text, 'user'::text), ('recebido', 'em_analise', 'pipeline'),
           ('em_analise', 'aguardando_revisao', 'pipeline'), ('aguardando_revisao', 'aprovado', 'moderator'),
           ('aprovado', 'publicado', 'pipeline')$$,
  'trilha de auditoria completa com autor de cada mudança');
select is((select actor_id from public.submission_events where submission_id = tests.id('s1') and to_status = 'aprovado'),
          tests.id('mod'), 'evento guarda quem moderou');
select is((select note from public.submission_events where submission_id = tests.id('s1') and to_status = 'aprovado'),
          'valores conferidos', 'evento guarda a nota da moderação');

select * from finish();
rollback;
