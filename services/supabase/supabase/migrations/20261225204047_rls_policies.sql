-- calc9d — privilégios mínimos + RLS em todas as tabelas expostas.
-- Modelo: anon não lê nada privado (só app_settings e data_releases, que são públicos);
-- authenticated lê/cria só o que é seu; moderator/admin leem tudo e mudam estado; o pipeline usa service_role
-- (BYPASSRLS, só no servidor/GitHub Actions). Column grants limitam o que cada papel pode escrever; os triggers
-- de 20261225204045 validam transições e campos (defesa em profundidade).

-- 1) zera os privilégios padrão dados pelo Supabase às tabelas novas
revoke all on public.app_settings, public.profiles, public.pipeline_runs, public.data_releases,
              public.submissions, public.submission_images, public.submission_events
  from anon, authenticated;
revoke all on private.status_transitions from anon, authenticated;
grant all on public.app_settings, public.profiles, public.pipeline_runs, public.data_releases,
             public.submissions, public.submission_images, public.submission_events
  to service_role;
grant select on private.status_transitions to service_role;
grant usage, select on all sequences in schema public to service_role;

-- 2) privilégios por papel (tabela/coluna)
grant select on public.app_settings to anon, authenticated;
grant update (sla_run_hours_utc, sla_capacity, sla_review_hours, sla_publish_hours, max_images_per_submission,
              max_bytes_per_image, max_submissions_per_day, allowed_mime_types)
  on public.app_settings to authenticated;                                          -- RLS: só admin

grant select on public.data_releases to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, role) on public.profiles to authenticated;              -- trigger: role só admin

grant select on public.pipeline_runs to authenticated;                              -- RLS: só staff

grant select on public.submissions to authenticated;
-- id pode vir do cliente (uuid v4) para ele montar o caminho <uid>/<id>/… antes do upload
grant insert (id, kind, game_name_guess, notes, lang, payload) on public.submissions to authenticated;
grant update (status, notes, rejection_reason, rejection_note, duplicate_of) on public.submissions to authenticated;

grant select, delete on public.submission_images to authenticated;
grant insert (submission_id, storage_path, mime_type, width, height, bytes, sha256)
  on public.submission_images to authenticated;

grant select on public.submission_events to authenticated;

-- 3) funções: nada executável por PUBLIC por padrão
-- (o Supabase concede EXECUTE a anon/authenticated/service_role por default privileges em public: revogar
--  explicitamente dos papéis, não só de PUBLIC)
revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function private.actor_kind(), private.is_staff(), private.settings() to anon, authenticated, service_role;
grant execute on function public.next_pipeline_run(timestamptz),
                          public.compute_eta(public.submission_status, timestamptz, integer, timestamptz)
  to anon, authenticated, service_role;

-- 4) RLS
alter table public.app_settings      enable row level security;
alter table public.profiles          enable row level security;
alter table public.pipeline_runs     enable row level security;
alter table public.data_releases     enable row level security;
alter table public.submissions       enable row level security;
alter table public.submission_images enable row level security;
alter table public.submission_events enable row level security;

-- app_settings: leitura pública; só admin altera
create policy app_settings_read on public.app_settings for select to anon, authenticated using (true);
create policy app_settings_admin_update on public.app_settings for update to authenticated
  using ((select private.actor_kind()) = 'admin') with check ((select private.actor_kind()) = 'admin');

-- data_releases: leitura pública (sem dados pessoais); escrita só service role
create policy data_releases_read on public.data_releases for select to anon, authenticated using (true);

-- profiles: cada um vê/edita o seu; staff vê todos; admin edita qualquer (papel)
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.is_staff()));
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy profiles_update_admin on public.profiles for update to authenticated
  using ((select private.actor_kind()) = 'admin') with check ((select private.actor_kind()) = 'admin');

-- pipeline_runs: só staff lê
create policy pipeline_runs_staff_read on public.pipeline_runs for select to authenticated
  using ((select private.is_staff()));

-- submissions
create policy submissions_select on public.submissions for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_staff()));
create policy submissions_insert_own on public.submissions for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'recebido');
create policy submissions_update_own on public.submissions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy submissions_update_staff on public.submissions for update to authenticated
  using ((select private.is_staff())) with check ((select private.is_staff()));

-- submission_images: dono (enquanto recebido para inserir/apagar) ou staff (leitura)
create policy submission_images_select on public.submission_images for select to authenticated
  using ((select private.is_staff())
         or exists (select 1 from public.submissions s
                    where s.id = submission_id and s.user_id = (select auth.uid())));
create policy submission_images_insert_own on public.submission_images for insert to authenticated
  with check (exists (select 1 from public.submissions s
                      where s.id = submission_id and s.user_id = (select auth.uid()) and s.status = 'recebido'));
create policy submission_images_delete_own on public.submission_images for delete to authenticated
  using (exists (select 1 from public.submissions s
                 where s.id = submission_id and s.user_id = (select auth.uid()) and s.status = 'recebido'));

-- submission_events: dono da contribuição ou staff; ninguém escreve (só trigger)
create policy submission_events_select on public.submission_events for select to authenticated
  using ((select private.is_staff())
         or exists (select 1 from public.submissions s
                    where s.id = submission_id and s.user_id = (select auth.uid())));
