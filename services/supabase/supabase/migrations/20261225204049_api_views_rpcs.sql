-- calc9d — API para o site e para o pipeline.
-- RPCs do site são SECURITY INVOKER: rodam com o papel de quem chama, então RLS + column grants + triggers valem.
-- Exceções documentadas: public_stats() (definer, devolve só agregados) e recompute_queue() (só service_role).

-- ───────────── site: minhas contribuições ─────────────
create function public.my_submissions()
returns table (
  id uuid, kind public.submission_kind, game_name_guess text, lang text, status public.submission_status,
  queue_position integer, eta timestamptz, eta_reason text, rejection_reason public.rejection_reason,
  rejection_note text, result_pack_version text, pr_url text, image_count integer,
  created_at timestamptz, updated_at timestamptz
)
language sql stable security invoker set search_path = '' as $$
  select s.id, s.kind, s.game_name_guess, s.lang, s.status, s.queue_position, s.eta, s.eta_reason,
         s.rejection_reason, s.rejection_note, s.result_pack_version, s.pr_url,
         (select count(*)::int from public.submission_images i where i.submission_id = s.id),
         s.created_at, s.updated_at
  from public.submissions s
  where s.user_id = (select auth.uid())
  order by s.created_at desc
$$;

-- ───────────── site: estado de uma contribuição (com histórico) ─────────────
create function public.submission_status(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'status', s.status, 'queue_position', s.queue_position, 'eta', s.eta, 'eta_reason', s.eta_reason,
    'rejection_reason', s.rejection_reason, 'rejection_note', s.rejection_note,
    'result_pack_version', s.result_pack_version, 'pr_url', s.pr_url, 'updated_at', s.updated_at,
    'events', coalesce((select jsonb_agg(jsonb_build_object('from', e.from_status, 'to', e.to_status,
                                                            'by', e.actor_kind, 'note', e.note, 'at', e.created_at)
                                         order by e.created_at, e.id)
                        from public.submission_events e where e.submission_id = s.id), '[]'::jsonb))
  from public.submissions s
  where s.id = p_id            -- RLS: só o dono ou staff enxergam a linha; outros recebem null
$$;

-- ───────────── site: cancelar (só o autor, só em recebido — validado pelo trigger) ─────────────
create function public.cancel_submission(p_id uuid) returns public.submission_status
language plpgsql security invoker set search_path = '' as $$
declare st public.submission_status;
begin
  update public.submissions set status = 'cancelado'
    where id = p_id and user_id = (select auth.uid())
    returning status into st;
  if st is null then raise exception 'contribuição não encontrada' using errcode = 'P0002'; end if;
  return st;
end $$;

-- ───────────── moderação ─────────────
create function public.moderation_queue()
returns table (
  id uuid, user_id uuid, display_name text, kind public.submission_kind, game_name_guess text, notes text,
  lang text, status public.submission_status, queue_position integer, eta timestamptz, pr_url text,
  pipeline_run_id uuid, image_count integer, created_at timestamptz, analyzed_at timestamptz
)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'apenas moderadores' using errcode = '42501'; end if;
  return query
    select s.id, s.user_id, p.display_name, s.kind, s.game_name_guess, s.notes, s.lang, s.status,
           s.queue_position, s.eta, s.pr_url, s.pipeline_run_id,
           (select count(*)::int from public.submission_images i where i.submission_id = s.id),
           s.created_at, s.analyzed_at
    from public.submissions s
    join public.profiles p on p.id = s.user_id
    where s.status in ('recebido', 'em_analise', 'aguardando_revisao')
    order by (s.status = 'aguardando_revisao') desc, s.created_at;
end $$;

create function public.moderate_submission(
  p_id uuid, p_status public.submission_status,
  p_reason public.rejection_reason default null, p_note text default null, p_duplicate_of uuid default null
) returns public.submission_status
language plpgsql security invoker set search_path = '' as $$
declare st public.submission_status;
begin
  if not private.is_staff() then raise exception 'apenas moderadores' using errcode = '42501'; end if;
  update public.submissions
     set status = p_status,
         rejection_reason = case when p_status = 'recusado' then p_reason else rejection_reason end,
         rejection_note   = case when p_status = 'recusado' then p_note   else rejection_note end,
         duplicate_of     = case when p_status = 'recusado' then p_duplicate_of else duplicate_of end
   where id = p_id
   returning status into st;
  if st is null then raise exception 'contribuição não encontrada' using errcode = 'P0002'; end if;
  return st;
end $$;

-- ───────────── estatísticas públicas (sem dados pessoais) ─────────────
-- SECURITY DEFINER de propósito: precisa contar linhas que o chamador não vê. Devolve só agregados.
create function public.public_stats() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'by_status', coalesce((select jsonb_object_agg(status, n)
                           from (select status, count(*) n from public.submissions group by status) x), '{}'::jsonb),
    'contributors', (select count(distinct user_id) from public.submissions where status = 'publicado'),
    'last_release', (select jsonb_build_object('version', r.version, 'published_at', r.published_at)
                     from public.data_releases r order by r.published_at desc limit 1),
    'last_run', (select jsonb_build_object('started_at', pr.started_at, 'finished_at', pr.finished_at,
                                           'processed', pr.processed)
                 from public.pipeline_runs pr order by pr.started_at desc limit 1),
    'next_run', public.next_pipeline_run(now()),
    'generated_at', now())
$$;

create view public.public_stats_view with (security_invoker = true) as
  select (st ->> 'generated_at')::timestamptz as generated_at,
         st -> 'by_status' as by_status,
         (st ->> 'contributors')::int as contributors,
         st -> 'last_release' ->> 'version' as last_release_version,
         (st -> 'last_release' ->> 'published_at')::timestamptz as last_release_at,
         (st ->> 'next_run')::timestamptz as next_run
  from public.public_stats() st;

-- ───────────── pipeline (service_role) ─────────────
-- Recalcula posição e ETA de toda a fila aberta (passo 7 do pipeline). Devolve quantas linhas mudaram.
create function public.recompute_queue(p_now timestamptz default now()) returns integer
language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  if private.actor_kind() <> 'service' then raise exception 'apenas service role' using errcode = '42501'; end if;
  with q as (
    select s.id, s.status, s.analyzed_at,
           case when s.status = 'recebido'
                then row_number() over (partition by (s.status = 'recebido') order by s.created_at, s.id) end as pos
    from public.submissions s
    where s.status in ('recebido', 'em_analise', 'aguardando_revisao')
  )
  update public.submissions s
     set queue_position = q.pos,
         eta = public.compute_eta(q.status, p_now, coalesce(q.pos, 1)::int, q.analyzed_at)
    from q
   where s.id = q.id
     and (s.queue_position is distinct from q.pos
          or s.eta is distinct from public.compute_eta(q.status, p_now, coalesce(q.pos, 1)::int, q.analyzed_at));
  get diagnostics n = row_count;
  return n;
end $$;

-- grants das funções novas
revoke execute on function public.my_submissions(), public.submission_status(uuid), public.cancel_submission(uuid),
  public.moderation_queue(), public.moderate_submission(uuid, public.submission_status, public.rejection_reason, text, uuid),
  public.public_stats(), public.recompute_queue(timestamptz)
  from public, anon, authenticated;
grant execute on function public.my_submissions(), public.submission_status(uuid), public.cancel_submission(uuid),
  public.moderation_queue(), public.moderate_submission(uuid, public.submission_status, public.rejection_reason, text, uuid)
  to authenticated, service_role;
grant execute on function public.public_stats() to anon, authenticated, service_role;
grant execute on function public.recompute_queue(timestamptz) to service_role;
revoke all on public.public_stats_view from anon, authenticated;
grant select on public.public_stats_view to anon, authenticated, service_role;
