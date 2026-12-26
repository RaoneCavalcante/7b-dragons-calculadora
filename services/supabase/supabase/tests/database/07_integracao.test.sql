-- GERADO por tests/local/build_tests.sh (header + bodies/07_integracao.sql) — edite o body.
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

-- ── payload: só o pipeline grava; dono e staff leem ──
select tests.login('a');
select throws_ok($$insert into public.submissions (kind, payload) values ('item', '{"x":1}')$$, '42501', null, 'usuário não envia payload');
insert into public.submissions (kind, game_name_guess) values ('item', 'Espada X'), ('set', null), ('pet', null);
select tests.reset();
insert into tests.ids select 's' || row_number() over (order by kind), id from public.submissions;  -- s1=item s2=set s3=pet
select tests.login('a');
select throws_ok($$update public.submissions set payload = '{"x":1}' where id = tests.id('s1')$$, '42501', null, 'usuário não altera payload');
select throws_ok($$update public.submissions set status_note = 'oi' where id = tests.id('s1')$$, '42501', null, 'usuário não grava status_note');

select tests.service();
update public.submissions set status = 'em_analise' where id in (tests.id('s1'), tests.id('s2'), tests.id('s3'));
update public.submissions
   set status = 'aguardando_revisao', pr_url = 'https://github.com/x/y/pull/7', result_pack_version = '1.2.0',
       status_note = 'Item lido; aguardando aprovação do moderador.',
       payload = '{"formato":"calc9d-extracao","versao":1,"itens":[{"id":"cm_espada_x","nome":"Espada X","tipo":"arma","ef":{"Crit":10}}],"sets":{},"acoes":[{"item_id":"cm_espada_x","acao":"novo"}]}'
 where id in (tests.id('s1'), tests.id('s2'));
select tests.login('a');
select is((select payload -> 'itens' -> 0 ->> 'nome' from public.submissions where id = tests.id('s1')), 'Espada X', 'dono lê o payload');
select is((select status_note from public.my_submissions() where id = tests.id('s1')), 'Item lido; aguardando aprovação do moderador.', 'my_submissions traz a status_note do pipeline');
select tests.login('b');
select is((select count(*)::int from public.submissions where payload is not null), 0, 'outro usuário não vê payload alheio');

-- ── moderação: fila com payload; "pedir ajustes" guarda a nota para o autor ──
select tests.login('mod');
select is((select payload -> 'acoes' -> 0 ->> 'acao' from public.moderation_queue() where id = tests.id('s1')), 'novo', 'moderation_queue devolve o payload');
select is(public.moderate_submission(tests.id('s2'), 'em_analise', p_note => 'Releia o bônus do set'), 'em_analise'::public.submission_status, 'moderador pede ajustes');
select is(public.moderate_submission(tests.id('s1'), 'aprovado'), 'aprovado'::public.submission_status, 'moderador aprova s1');
select ok(exists (select 1 from public.moderation_queue() where id = tests.id('s1') and status = 'aprovado'), 'aprovado continua na fila aberta (até o deploy)');
select tests.login('a');
select is((select status_note from public.my_submissions() where id = tests.id('s2')), 'Releia o bônus do set', 'autor vê a nota do pedido de ajustes');
select is((public.submission_status(tests.id('s2')) -> 'events' -> -1 ->> 'note'), 'Releia o bônus do set', 'nota também no histórico (submission_status)');
select is((select status_note from public.my_submissions() where id = tests.id('s1')), null, 'aprovar sem nota limpa a nota anterior');
select is((select eta from public.submissions where id = tests.id('s1')),
          public.compute_eta('aprovado', now(), 1, (select analyzed_at from public.submissions where id = tests.id('s1'))), 'ETA de aprovado = janela de revisão');

-- reanálise: novo analyzed_at
select tests.service();
update public.submissions set analyzed_at = now() - interval '3 days' where id = tests.id('s2');
update public.submissions set status = 'aguardando_revisao' where id = tests.id('s2');
select ok((select analyzed_at > now() - interval '1 minute' from public.submissions where id = tests.id('s2')), 'nova análise renova analyzed_at');

-- ── pós-deploy: publicado + item publicado em my_submissions ──
update public.submissions set status = 'publicado', published_item_id = 'cm_espada_x', published_item_name = 'Espada X'
 where id = tests.id('s1');
select throws_ok($$update public.submissions set published_item_id = 'Nao Valido!' where id = tests.id('s1')$$, '23514', null, 'published_item_id validado (só [a-z0-9_])');
select tests.login('a');
select results_eq($$select status::text, published_item_id, published_item_name, published_at is not null from public.my_submissions() where id = tests.id('s1')$$,
                  $$values ('publicado'::text, 'cm_espada_x'::text, 'Espada X'::text, true)$$, 'my_submissions traz published_at e o item publicado');
select tests.login('mod');
select is((select count(*)::int from public.moderation_queue() where id = tests.id('s1')), 0, 'publicado sai da fila');

-- ── retenção do Storage ──
select tests.service();
insert into public.submission_images (submission_id, storage_path, mime_type, width, height, bytes, sha256) values
  (tests.id('s1'), tests.id('a') || '/' || tests.id('s1') || '/1.webp', 'image/webp', 10, 10, 1000, repeat('a', 64)),
  (tests.id('s2'), tests.id('a') || '/' || tests.id('s2') || '/1.webp', 'image/webp', 10, 10, 1000, repeat('b', 64)),
  (tests.id('s3'), tests.id('a') || '/' || tests.id('s3') || '/1.webp', 'image/webp', 10, 10, 1000, repeat('c', 64));
update public.submissions set status = 'recusado', rejection_reason = 'ilegivel' where id = tests.id('s3');
select tests.login('a');
select throws_ok($$select * from public.storage_cleanup_candidates()$$, '42501', null, 'usuário não chama a limpeza');
select throws_ok($$select public.mark_images_purged(array['x'])$$, '42501', null, 'usuário não marca imagens');
select tests.service();
select is((select count(*)::int from public.storage_cleanup_candidates(now() + interval '29 days')), 0, 'recusado há < 30 dias e publicado há < 90: nada sai');
select results_eq($$select submission_id, reason from public.storage_cleanup_candidates(now() + interval '31 days')$$,
                  $$values (tests.id('s3'), 'retencao_recusado'::text)$$, 'recusado há 30+ dias sai');
select is((select count(*)::int from public.storage_cleanup_candidates(now() + interval '91 days')), 2, 'publicado há 90+ dias também sai');
select ok(not exists (select 1 from public.storage_cleanup_candidates(now() + interval '3650 days') where submission_id = tests.id('s2')), 'contribuição aberta nunca sai');
select tests.reset(); update public.app_settings set storage_budget_bytes = 2000; select tests.service();
select results_eq($$select submission_id, reason from public.storage_cleanup_candidates()$$,
                  $$values (tests.id('s1'), 'orcamento'::text)$$, 'acima do orçamento: o final mais antigo sai (só até caber)');
select is(public.mark_images_purged(array[tests.id('a') || '/' || tests.id('s1') || '/1.webp', tests.id('a') || '/' || tests.id('s2') || '/1.webp']), 1,
          'mark_images_purged marca só a de contribuição final');
select is((select count(*)::int from public.storage_cleanup_candidates()), 0, 'apagada não volta como candidata (e já cabe no orçamento)');
select is((select count(*)::int from public.submission_images where sha256 = repeat('a', 64)), 1, 'metadados (sha256) ficam para o dedupe');


-- ── rate limit de Storage por usuário (24 h) ──
select tests.reset(); update public.app_settings set max_images_per_day = 2;
select tests.login('b'); insert into public.submissions (kind) values ('item'), ('set');
select tests.reset(); insert into tests.ids select 'b' || row_number() over (order by kind), id from public.submissions where user_id = tests.id('b');
select tests.login('b');
select lives_ok(format($$insert into storage.objects (bucket_id, name) values ('submissions', %L), ('submissions', %L)$$,
                       tests.id('b') || '/' || tests.id('b1') || '/1.webp', tests.id('b') || '/' || tests.id('b2') || '/1.webp'), 'B sobe 2 imagens em 2 envios');
select throws_ok(format($$insert into storage.objects (bucket_id, name) values ('submissions', %L)$$, tests.id('b') || '/' || tests.id('b2') || '/2.webp'),
                 '42501', null, 'terceira imagem em 24 h barrada (max_images_per_day), mesmo em envio com vaga');
select tests.login('a');
select is((select count(*)::int from storage.objects where bucket_id = 'submissions'), 0, 'limite é por usuário (A não vê nem é afetado pelos de B)');

select * from finish();
rollback;
