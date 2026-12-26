-- calc9d — integração: novo estado "aprovado" (moderador aprovou; o pós-deploy do pipeline marca "publicado" depois
-- que os dados estão no ar). Arquivo separado de propósito: um valor novo de enum só pode ser USADO depois do commit
-- da transação que o criou, e o Supabase CLI aplica cada migração na sua própria transação.
alter type public.submission_status add value if not exists 'aprovado' after 'aguardando_revisao';
