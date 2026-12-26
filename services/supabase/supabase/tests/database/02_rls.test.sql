-- GERADO por tests/local/build_tests.sh (header + bodies/02_rls.sql) — edite o body.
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
select plan(38);
select tests.new_user('a'); select tests.new_user('b'); select tests.new_user('mod', 'moderator'); select tests.new_user('adm', 'admin');
insert into public.pipeline_runs (processed) values (0);

-- perfil criado pelo trigger de auth.users
select is((select display_name from public.profiles where id = tests.id('a')), 'Teste a', 'perfil criado com display_name');

-- ── anon ──
select tests.anon();
select throws_ok($$select * from public.submissions$$, '42501', null, 'anon: submissions negado');
select throws_ok($$select * from public.profiles$$, '42501', null, 'anon: profiles negado');
select throws_ok($$select * from public.submission_events$$, '42501', null, 'anon: eventos negado');
select throws_ok($$insert into public.submissions (kind) values ('item')$$, '42501', null, 'anon: não envia');
select lives_ok($$select * from public.data_releases$$, 'anon lê releases');
select is((select max_images_per_submission from public.app_settings), 5, 'anon lê limites públicos');

-- ── usuário A cria ──
select tests.login('a');
select lives_ok($$insert into public.submissions (kind, game_name_guess, notes) values ('item', 'Espada X', 'print do baú')$$, 'A envia');
select lives_ok($$insert into public.submissions (id, kind) values ('00000000-0000-4000-8000-000000000001', 'pet')$$, 'A pode escolher o uuid da contribuição');
select tests.reset(); delete from public.submissions where id = '00000000-0000-4000-8000-000000000001'; select tests.login('a');
select throws_ok($$insert into public.submissions (kind, status) values ('item', 'publicado')$$, '42501', null, 'A não escolhe estado');
select throws_ok($$insert into public.submissions (kind, user_id) values ('item', tests.id('b'))$$, '42501', null, 'A não envia em nome de B');
select is((select count(*)::int from public.submissions), 1, 'A vê só a sua');
select is((select status::text from public.submissions), 'recebido', 'criada em recebido');
select is((select count(*)::int from public.submission_events), 1, 'A vê o evento de criação');
select is((select count(*)::int from public.profiles), 1, 'A vê só o próprio perfil');
select is((select count(*)::int from public.pipeline_runs), 0, 'A não vê execuções do pipeline');
select throws_ok($$update public.profiles set role = 'admin' where id = tests.id('a')$$, '42501', null, 'A não se promove');
select lives_ok($$update public.profiles set display_name = 'Novo nome' where id = tests.id('a')$$, 'A muda o próprio nome');
select throws_ok($$update public.submissions set eta = now()$$, '42501', null, 'A não grava eta');
insert into tests.ids select 'sa', id from public.submissions limit 1;

-- ── usuário B ──
select tests.login('b');
select is((select count(*)::int from public.submissions), 0, 'B não vê a de A');
select is((select count(*)::int from public.submission_events), 0, 'B não vê eventos de A');
select is(public.submission_status(tests.id('sa')), null, 'B: submission_status da de A = null');
update public.submissions set notes = 'invadido' where id = tests.id('sa');
select throws_ok($$insert into public.submission_images (submission_id, storage_path, mime_type, width, height, bytes, sha256)
  values (tests.id('sa'), tests.id('b') || '/' || tests.id('sa') || '/1.webp', 'image/webp', 10, 10, 100, repeat('a', 64))$$,
  '42501', null, 'B não anexa imagem na de A');
select tests.reset();
select is((select notes from public.submissions where id = tests.id('sa')), 'print do baú', 'update de B não afetou A (RLS filtra)');

-- ── imagens e storage (A) ──
select tests.login('a');
select lives_ok(format($$insert into public.submission_images (submission_id, storage_path, mime_type, width, height, bytes, sha256)
  values (%L, %L, 'image/png', 800, 600, 150000, repeat('1', 64))$$, tests.id('sa'), tests.id('a') || '/' || tests.id('sa') || '/1.png'),
  'A anexa imagem');
select throws_ok(format($$insert into public.submission_images (submission_id, storage_path, mime_type, width, height, bytes, sha256)
  values (%L, %L, 'image/png', 800, 600, 150000, repeat('1', 64))$$, tests.id('sa'), tests.id('a') || '/' || tests.id('sa') || '/2.png'),
  '23505', null, 'mesma imagem (sha256) duas vezes bloqueada');
select throws_ok(format($$insert into public.submission_images (submission_id, storage_path, mime_type, width, height, bytes, sha256)
  values (%L, %L, 'image/gif', 8, 8, 100, repeat('2', 64))$$, tests.id('sa'), tests.id('a') || '/' || tests.id('sa') || '/x.gif'),
  '23514', null, 'gif recusado');
select throws_ok(format($$insert into public.submission_images (submission_id, storage_path, mime_type, width, height, bytes, sha256)
  values (%L, %L, 'image/png', 8, 8, 3000000, repeat('3', 64))$$, tests.id('sa'), tests.id('a') || '/' || tests.id('sa') || '/g.png'),
  '23514', null, 'imagem > 2 MB recusada');
select lives_ok(format($$insert into storage.objects (bucket_id, name, owner_id) values ('submissions', %L, %L)$$,
  tests.id('a') || '/' || tests.id('sa') || '/1.png', tests.id('a')), 'A sobe arquivo na própria pasta');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('submissions', %L)$$,
  tests.id('b') || '/' || tests.id('sa') || '/1.png'), '42501', null, 'A não sobe na pasta de B');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('submissions', %L)$$,
  tests.id('a') || '/' || gen_random_uuid() || '/1.png'), '42501', null, 'A não sobe para contribuição inexistente');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('thumbs', %L)$$, 'x.webp'),
  '42501', null, 'usuário não escreve em thumbs');
select throws_ok(format($$insert into storage.objects (bucket_id, name) select 'submissions', %L || n || '.png' from generate_series(2, 6) n$$,
  tests.id('a') || '/' || tests.id('sa') || '/'), '42501', null, 'lote que passaria de 5 arquivos é bloqueado');
select lives_ok(format($$insert into storage.objects (bucket_id, name) select 'submissions', %L || n || '.png' from generate_series(2, 5) n$$,
  tests.id('a') || '/' || tests.id('sa') || '/'), 'até 5 arquivos por contribuição');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('submissions', %L)$$,
  tests.id('a') || '/' || tests.id('sa') || '/6.png'), '42501', null, '6º arquivo bloqueado');

select tests.login('b');
select is((select count(*)::int from storage.objects where bucket_id = 'submissions'), 0, 'B não lista arquivos de A');

-- ── moderador ──
select tests.login('mod');
select is((select count(*)::int from public.submissions), 1, 'moderador vê todas');
select is((select count(*)::int from storage.objects where bucket_id = 'submissions'), 5, 'moderador lê os prints');

select * from finish();
rollback;
