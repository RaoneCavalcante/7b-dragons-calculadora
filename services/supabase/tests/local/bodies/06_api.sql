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
