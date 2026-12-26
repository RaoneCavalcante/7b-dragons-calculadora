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
