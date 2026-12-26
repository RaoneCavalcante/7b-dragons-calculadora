-- Seed de DESENVOLVIMENTO (supabase db reset). Sem dados pessoais e sem usuários: crie contas pelo Auth local
-- (Studio em http://127.0.0.1:54323) e promova a moderador com:
--   update public.profiles set role = 'moderator' where id = '<uuid>';
insert into public.data_releases (version, manifest, manifest_sha256, changelog)
values ('0.0.1', '{"packs": []}'::jsonb, repeat('0', 64), 'release fictícia de desenvolvimento')
on conflict (version) do nothing;
