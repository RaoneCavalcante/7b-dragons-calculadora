-- GERADO por tests/local/build_tests.sh (header + bodies/01_schema.sql) — edite o body.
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
select plan(29);

-- RLS ligada em toda tabela do schema public
select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  0, 'RLS ligada em todas as tabelas de public');
select has_table('public', t, 'tabela ' || t) from unnest(array['profiles','submissions','submission_images',
  'pipeline_runs','submission_events','data_releases','app_settings']) t;
select enum_has_labels('public', 'submission_status',
  array['recebido','em_analise','aguardando_revisao','aprovado','publicado','recusado','cancelado'], 'estados = fluxo.js');
select enum_has_labels('public', 'submission_kind', array['item','set','ornament','epithet','pet','correction'], 'tipos');
select enum_has_labels('public', 'rejection_reason',
  array['duplicado','ilegivel','nao_e_item','dados_conflitantes','imagem_impropria','outro'], 'motivos = MOTIVOS_RECUSA');

-- buckets
select results_eq($$select id, public, file_size_limit, allowed_mime_types from storage.buckets order by id$$,
  $$values ('submissions', false, 2097152::bigint, array['image/png','image/jpeg','image/webp']),
           ('thumbs', true, 262144::bigint, array['image/webp','image/png'])$$,
  'buckets submissions (privado, 2 MB, png/jpeg/webp) e thumbs (público)');
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects'
           and policyname like 'submissions:%' and cmd = 'UPDATE'), 0, 'sem UPDATE/upsert em submissions');
select is((select count(*)::int from pg_policies where schemaname = 'storage' and tablename = 'objects'
           and (qual like '%thumbs%' or with_check like '%thumbs%')), 0, 'thumbs sem policy de escrita (só service role)');

-- privilégios de funções
select ok(not has_function_privilege('anon', 'public.recompute_queue(timestamptz)', 'execute'), 'anon não recalcula fila');
select ok(not has_function_privilege('authenticated', 'public.recompute_queue(timestamptz)', 'execute'), 'usuário não recalcula fila');
select ok(not has_function_privilege('anon', 'public.my_submissions()', 'execute'), 'anon não chama my_submissions');
select ok(has_function_privilege('anon', 'public.public_stats()', 'execute'), 'anon chama public_stats');
select ok(not has_table_privilege('anon', 'public.submissions', 'select'), 'anon sem SELECT em submissions');
select ok(not has_column_privilege('authenticated', 'public.submissions', 'eta', 'update'), 'usuário não grava eta');
select ok(not has_column_privilege('authenticated', 'public.submissions', 'status', 'insert'), 'usuário não escolhe estado no insert');
select ok(not has_table_privilege('authenticated', 'public.submission_events', 'insert'), 'ninguém insere eventos direto');
select ok(not has_column_privilege('authenticated', 'public.submissions', 'payload', 'insert'), 'usuário não envia payload (é do pipeline)');
select ok(not has_column_privilege('authenticated', 'public.submissions', 'payload', 'update'), 'usuário não altera payload');
select ok(not has_column_privilege('authenticated', 'public.submissions', 'published_item_id', 'update'), 'usuário não grava published_item_id');
select ok(not has_function_privilege('authenticated', 'public.storage_cleanup_candidates(timestamptz, integer)', 'execute'), 'usuário não lista limpeza do Storage');
select ok(not has_function_privilege('anon', 'public.mark_images_purged(text[])', 'execute'), 'anon não marca imagens apagadas');
select ok(has_function_privilege('service_role', 'public.storage_cleanup_candidates(timestamptz, integer)', 'execute'), 'service role chama a limpeza');
-- nenhuma função de public executável por anon além das públicas de propósito
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')),
  array['compute_eta', 'next_pipeline_run', 'public_stats'], 'anon só executa compute_eta, next_pipeline_run e public_stats');

select * from finish();
rollback;
