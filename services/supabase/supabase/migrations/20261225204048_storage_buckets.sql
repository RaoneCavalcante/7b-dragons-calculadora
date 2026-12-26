-- calc9d — Storage.
-- submissions: PRIVADO. Caminho obrigatório <uid>/<submission_id>/<arquivo>. Só PNG/JPEG/WEBP, ≤ 2 MB (limite do
--              bucket, conferido pelo próprio Storage), no máximo app_settings.max_images_per_submission objetos por
--              contribuição, e só enquanto ela está em "recebido". Sem UPDATE (sem upsert: arquivo enviado é imutável).
-- thumbs:      PÚBLICO para leitura (URL pública/CDN); nenhuma policy de escrita → só service role (pipeline).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('submissions', 'submissions', false, 2097152, array['image/png', 'image/jpeg', 'image/webp']),
  ('thumbs',      'thumbs',      true,  262144,  array['image/webp', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Pode o usuário atual enviar para este caminho? (dono, contribuição em recebido, abaixo do limite de imagens)
-- VOLATILE de propósito: enxerga linhas inseridas antes no mesmo comando (insert em lote não fura o limite).
create function private.can_upload_submission_object(p_name text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  parts text[] := storage.foldername(p_name);
  uid uuid := auth.uid();
  sid uuid;
  n int;
begin
  if uid is null or cardinality(parts) <> 2 or parts[1] <> uid::text then return false; end if;
  if parts[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  sid := parts[2]::uuid;
  if not exists (select 1 from public.submissions s
                 where s.id = sid and s.user_id = uid and s.status = 'recebido') then
    return false;
  end if;
  select count(*) into n from storage.objects o
    where o.bucket_id = 'submissions' and o.name like uid::text || '/' || sid::text || '/%';
  return n < (private.settings()).max_images_per_submission;
end $$;

-- Pode apagar? (dono, contribuição ainda em recebido)
create function private.can_delete_submission_object(p_name text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare parts text[] := storage.foldername(p_name); uid uuid := auth.uid();
begin
  if uid is null or cardinality(parts) <> 2 or parts[1] <> uid::text
     or parts[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return exists (select 1 from public.submissions s
                 where s.id = parts[2]::uuid and s.user_id = uid and s.status = 'recebido');
end $$;

revoke execute on function private.can_upload_submission_object(text), private.can_delete_submission_object(text)
  from public, anon, authenticated;
grant execute on function private.can_upload_submission_object(text), private.can_delete_submission_object(text)
  to authenticated;

create policy "submissions: dono envia" on storage.objects for insert to authenticated
  with check (bucket_id = 'submissions' and private.can_upload_submission_object(name));

create policy "submissions: dono ou staff le" on storage.objects for select to authenticated
  using (bucket_id = 'submissions'
         and ((storage.foldername(name))[1] = (select auth.uid())::text or (select private.is_staff())));

create policy "submissions: dono apaga em recebido" on storage.objects for delete to authenticated
  using (bucket_id = 'submissions' and private.can_delete_submission_object(name));
