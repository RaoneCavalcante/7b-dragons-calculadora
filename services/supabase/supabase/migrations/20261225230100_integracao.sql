-- calc9d — integração backend × site × pipeline (QA de integração, 25/12/2026).
--  1) submissions.payload = campos extraídos pelo PIPELINE (formato calc9d-extracao v1). Só service role grava
--     (o usuário não envia mais payload); dono e staff leem (RLS). moderation_queue() devolve o payload.
--  2) submissions.status_note = mensagem para quem enviou sobre o estado atual: nota do moderador em "pedir ajustes"
--     / "aprovar" e o resumo do pipeline na análise. Some na próxima transição (a trilha de eventos guarda o histórico).
--  3) published_item_id / published_item_name (preenchidos pelo pós-deploy) + published_at em my_submissions(),
--     para o botão "Abrir na calculadora".
--  4) Moderador aprova (→ aprovado); só o pipeline (pós-deploy) publica. Moderador não aprova o próprio envio
--     (admin pode). Fila aberta passa a incluir "aprovado".
--  5) Retenção dos prints no Storage (1 GB do plano Free): storage_cleanup_candidates() + mark_images_purged(),
--     chamadas pelo passo "limpar" do pipeline (os arquivos são apagados pela API do Storage, não por SQL).

-- ───────────────────────── colunas ─────────────────────────
alter table public.submissions
  add column status_note         text check (char_length(status_note) <= 1000),
  add column published_item_id   text check (published_item_id ~ '^[a-z0-9_]{1,80}$'),
  add column published_item_name text check (char_length(published_item_name) <= 160);
comment on column public.submissions.payload is
  'Campos lidos pelo pipeline (calc9d-extracao v1: {formato, versao, itens[], sets{}, acoes[]}). Só service role grava; dono e staff leem.';
comment on column public.submissions.status_note is
  'Mensagem para o autor sobre o estado atual (moderador ou pipeline). Limpa a cada transição sem nota nova.';
comment on column public.submissions.published_item_id is 'Item publicado (id no catálogo), gravado pelo pós-deploy.';

alter table public.submission_images add column purged_at timestamptz;
comment on column public.submission_images.purged_at is
  'Quando o arquivo foi apagado do Storage pela retenção. A linha (sha256) fica para o dedupe.';

alter table public.app_settings
  add column retention_cancelled_days integer not null default 7   check (retention_cancelled_days >= 1),
  add column retention_rejected_days  integer not null default 30  check (retention_rejected_days >= 1),
  add column retention_published_days integer not null default 90  check (retention_published_days >= 1),
  add column storage_budget_bytes     bigint  not null default 838860800 check (storage_budget_bytes > 0);

drop index if exists public.submissions_open_queue_idx;
create index submissions_open_queue_idx on public.submissions (status, created_at)
  where status in ('recebido', 'em_analise', 'aguardando_revisao', 'aprovado');

-- ───────────────────────── privilégios de coluna ─────────────────────────
revoke insert (payload) on public.submissions from authenticated;          -- payload agora é do pipeline
grant update (status_note) on public.submissions to authenticated;         -- trigger: só staff
grant update (retention_cancelled_days, retention_rejected_days, retention_published_days, storage_budget_bytes)
  on public.app_settings to authenticated;                                 -- RLS: só admin

-- ───────────────────────── transições (espelho de QUEM_PODE) ─────────────────────────
delete from private.status_transitions
 where from_status = 'aguardando_revisao' and to_status = 'publicado' and actor = 'moderador';
insert into private.status_transitions (from_status, to_status, actor) values
  ('aguardando_revisao', 'aprovado',   'moderador'),
  ('aprovado',           'recusado',   'moderador'),
  ('aprovado',           'em_analise', 'moderador'),
  ('aprovado',           'publicado',  'pipeline')
on conflict do nothing;

-- ───────────────────────── ETA: "aprovado" conta como a janela de revisão ─────────────────────────
create or replace function public.compute_eta(
  p_status      public.submission_status,
  p_now         timestamptz default now(),
  p_position    integer default 1,
  p_analyzed_at timestamptz default null
) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  s public.app_settings := private.settings();
  ex timestamptz;
  laps int;
begin
  if p_status in ('publicado', 'recusado', 'cancelado') then return null; end if;
  if p_status in ('aguardando_revisao', 'aprovado') then
    return greatest(p_now, coalesce(p_analyzed_at, p_now) + make_interval(hours => s.sla_review_hours))
           + make_interval(hours => s.sla_publish_hours);
  end if;
  ex := case when p_status = 'em_analise' then p_now else public.next_pipeline_run(p_now) end;
  laps := greatest(0, ceil(greatest(1, coalesce(p_position, 1))::numeric / s.sla_capacity)::int - 1);
  for i in 1..laps loop ex := public.next_pipeline_run(ex); end loop;
  return ex + make_interval(hours => s.sla_review_hours + s.sla_publish_hours);
end $$;

-- ───────────────────────── triggers ─────────────────────────
create or replace function private.submissions_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a text := private.actor_kind();
  s public.app_settings := private.settings();
  n int;
begin
  if a = 'anon' then raise exception 'login necessário' using errcode = '42501'; end if;
  if a <> 'service' then
    new.user_id := auth.uid();
    -- usuário (e moderador enviando como contribuidor) sempre cria em "recebido", sem campos do pipeline/moderação
    new.status := 'recebido';
    new.rejection_reason := null; new.rejection_note := null; new.duplicate_of := null;
    new.pipeline_run_id := null; new.result_pack_version := null; new.pr_url := null;
    new.analyzed_at := null; new.published_at := null;
    new.payload := null; new.status_note := null; new.published_item_id := null; new.published_item_name := null;
    new.created_at := now();
    -- rate limit: janela móvel de 24 h; lock por usuário evita corrida entre inserts simultâneos
    perform pg_advisory_xact_lock(hashtextextended('calc9d.submissions.' || new.user_id::text, 0));
    select count(*) into n from public.submissions
      where user_id = new.user_id and created_at > now() - interval '24 hours';
    if n >= s.max_submissions_per_day then
      raise exception 'limite de % envios por 24 h atingido', s.max_submissions_per_day
        using errcode = 'P0001', hint = 'rate_limit';
    end if;
  end if;
  if new.status = 'recebido' then
    select count(*) + 1 into n from public.submissions
      where status = 'recebido' and created_at <= new.created_at;
    new.queue_position := n;
  end if;
  new.eta := public.compute_eta(new.status, now(), coalesce(new.queue_position, 1), new.analyzed_at);
  new.eta_reason := case when new.eta is null then null
                         else format('fila: posição %s; execuções %s UTC; revisão %sh + publicação %sh',
                                     coalesce(new.queue_position, 1), array_to_string(s.sla_run_hours_utc, '/'),
                                     s.sla_review_hours, s.sla_publish_hours) end;
  new.updated_at := now();
  return new;
end $$;

create or replace function private.submissions_before_update() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a text := private.actor_kind();
  who text := case a when 'service' then 'pipeline' when 'admin' then 'moderador'
                     when 'moderator' then 'moderador' when 'user' then 'usuario' end;
  is_owner boolean := new.user_id = auth.uid();
begin
  if a = 'anon' then raise exception 'login necessário' using errcode = '42501'; end if;
  if new.id <> old.id or new.user_id <> old.user_id or new.created_at <> old.created_at or new.kind <> old.kind then
    raise exception 'campo imutável' using errcode = '42501';
  end if;
  if a <> 'service' then
    -- campos do pipeline: só service role (as column grants já barram; isto é defesa em profundidade)
    if (new.eta, new.eta_reason, new.queue_position, new.pipeline_run_id, new.result_pack_version, new.pr_url,
        new.analyzed_at, new.published_at, new.payload, new.game_name_guess, new.lang,
        new.published_item_id, new.published_item_name)
       is distinct from
       (old.eta, old.eta_reason, old.queue_position, old.pipeline_run_id, old.result_pack_version, old.pr_url,
        old.analyzed_at, old.published_at, old.payload, old.game_name_guess, old.lang,
        old.published_item_id, old.published_item_name) then
      raise exception 'campo reservado ao pipeline' using errcode = '42501';
    end if;
    if new.notes is distinct from old.notes and not (is_owner and old.status = 'recebido') then
      raise exception 'notas só pelo autor e só em recebido' using errcode = '42501';
    end if;
    if a = 'user' and (new.rejection_reason, new.rejection_note, new.duplicate_of, new.status_note)
                      is distinct from (old.rejection_reason, old.rejection_note, old.duplicate_of, old.status_note) then
      raise exception 'campo reservado à moderação' using errcode = '42501';
    end if;
  end if;

  if new.status is distinct from old.status then
    -- usuário só mexe no que é seu (RLS já garante; moderador cancelando o próprio envio também cai aqui)
    if not exists (select 1 from private.status_transitions t
                   where t.from_status = old.status and t.to_status = new.status
                     and (t.actor = who or (t.actor = 'usuario' and is_owner))) then
      raise exception 'transição não permitida: % → % (%)', old.status, new.status, who
        using errcode = '42501';
    end if;
    -- conflito de interesse: moderador não aprova o próprio envio (admin pode — projeto de uma pessoa só)
    if new.status = 'aprovado' and a = 'moderator' and is_owner then
      raise exception 'moderador não aprova o próprio envio' using errcode = '42501';
    end if;
    if new.status = 'recusado' and new.rejection_reason is null then
      raise exception 'recusa precisa de motivo' using errcode = '23514';
    end if;
    -- nota do estado anterior não vale para o novo (o histórico fica em submission_events)
    if new.status_note is not distinct from old.status_note then new.status_note := null; end if;
    -- nova análise = novo analyzed_at (senão a janela de revisão contaria da análise anterior)
    if new.status = 'aguardando_revisao' and new.analyzed_at is not distinct from old.analyzed_at then
      new.analyzed_at := now();
    end if;
    if new.status = 'publicado' then new.published_at := coalesce(new.published_at, now()); end if;
    if new.status <> 'recebido' then new.queue_position := null; end if;
    new.eta := public.compute_eta(new.status, now(), coalesce(new.queue_position, 1), new.analyzed_at);
    if new.eta is null then new.eta_reason := null; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;

-- auditoria: a nota do evento é o motivo da recusa ou a status_note da transição
create or replace function private.submissions_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare a text := private.actor_kind();
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.submission_events (submission_id, from_status, to_status, actor_id, actor_kind, note)
    values (new.id,
            case when tg_op = 'UPDATE' then old.status end,
            new.status,
            case when a = 'service' then null else auth.uid() end,
            case a when 'service' then 'pipeline' when 'anon' then 'system' else a end,
            left(case when new.status = 'recusado' then concat_ws(': ', new.rejection_reason::text, new.rejection_note)
                      else new.status_note end, 1000));
  end if;
  return null;
end $$;

-- ───────────────────────── API do site ─────────────────────────
drop function public.my_submissions();
create function public.my_submissions()
returns table (
  id uuid, kind public.submission_kind, game_name_guess text, lang text, status public.submission_status,
  queue_position integer, eta timestamptz, eta_reason text, rejection_reason public.rejection_reason,
  rejection_note text, result_pack_version text, pr_url text, image_count integer,
  created_at timestamptz, updated_at timestamptz,
  status_note text, analyzed_at timestamptz, published_at timestamptz,
  published_item_id text, published_item_name text, notes text
)
language sql stable security invoker set search_path = '' as $$
  select s.id, s.kind, s.game_name_guess, s.lang, s.status, s.queue_position, s.eta, s.eta_reason,
         s.rejection_reason, s.rejection_note, s.result_pack_version, s.pr_url,
         (select count(*)::int from public.submission_images i where i.submission_id = s.id),
         s.created_at, s.updated_at,
         s.status_note, s.analyzed_at, s.published_at, s.published_item_id, s.published_item_name, s.notes
  from public.submissions s
  where s.user_id = (select auth.uid())
  order by s.created_at desc
$$;

create or replace function public.submission_status(p_id uuid) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', s.id, 'status', s.status, 'queue_position', s.queue_position, 'eta', s.eta, 'eta_reason', s.eta_reason,
    'rejection_reason', s.rejection_reason, 'rejection_note', s.rejection_note, 'status_note', s.status_note,
    'result_pack_version', s.result_pack_version, 'pr_url', s.pr_url, 'updated_at', s.updated_at,
    'published_at', s.published_at, 'published_item_id', s.published_item_id,
    'published_item_name', s.published_item_name,
    'events', coalesce((select jsonb_agg(jsonb_build_object('from', e.from_status, 'to', e.to_status,
                                                            'by', e.actor_kind, 'note', e.note, 'at', e.created_at)
                                         order by e.created_at, e.id)
                        from public.submission_events e where e.submission_id = s.id), '[]'::jsonb))
  from public.submissions s
  where s.id = p_id            -- RLS: só o dono ou staff enxergam a linha; outros recebem null
$$;

drop function public.moderation_queue();
create function public.moderation_queue()
returns table (
  id uuid, user_id uuid, display_name text, kind public.submission_kind, game_name_guess text, notes text,
  lang text, status public.submission_status, queue_position integer, eta timestamptz, pr_url text,
  pipeline_run_id uuid, image_count integer, created_at timestamptz, analyzed_at timestamptz,
  payload jsonb, status_note text, result_pack_version text
)
language plpgsql stable security invoker set search_path = '' as $$
begin
  if not private.is_staff() then raise exception 'apenas moderadores' using errcode = '42501'; end if;
  return query
    select s.id, s.user_id, p.display_name, s.kind, s.game_name_guess, s.notes, s.lang, s.status,
           s.queue_position, s.eta, s.pr_url, s.pipeline_run_id,
           (select count(*)::int from public.submission_images i where i.submission_id = s.id),
           s.created_at, s.analyzed_at, s.payload, s.status_note, s.result_pack_version
    from public.submissions s
    join public.profiles p on p.id = s.user_id
    where s.status in ('recebido', 'em_analise', 'aguardando_revisao', 'aprovado')
    order by (s.status = 'aguardando_revisao') desc, (s.status = 'aprovado') desc, s.created_at;
end $$;

-- p_note: em "recusado" vira rejection_note; nas outras transições vira status_note (o autor vê).
create or replace function public.moderate_submission(
  p_id uuid, p_status public.submission_status,
  p_reason public.rejection_reason default null, p_note text default null, p_duplicate_of uuid default null
) returns public.submission_status
language plpgsql security invoker set search_path = '' as $$
declare
  st public.submission_status;
  nota text := nullif(left(btrim(coalesce(p_note, '')), 1000), '');
begin
  if not private.is_staff() then raise exception 'apenas moderadores' using errcode = '42501'; end if;
  update public.submissions
     set status = p_status,
         rejection_reason = case when p_status = 'recusado' then p_reason else rejection_reason end,
         rejection_note   = case when p_status = 'recusado' then nota     else rejection_note end,
         duplicate_of     = case when p_status = 'recusado' then p_duplicate_of else duplicate_of end,
         status_note      = case when p_status = 'recusado' then null else nota end
   where id = p_id
   returning status into st;
  if st is null then raise exception 'contribuição não encontrada' using errcode = 'P0002'; end if;
  return st;
end $$;

-- ───────────────────────── pipeline ─────────────────────────
create or replace function public.recompute_queue(p_now timestamptz default now()) returns integer
language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  if private.actor_kind() <> 'service' then raise exception 'apenas service role' using errcode = '42501'; end if;
  with q as (
    select s.id, s.status, s.analyzed_at,
           case when s.status = 'recebido'
                then row_number() over (partition by (s.status = 'recebido') order by s.created_at, s.id) end as pos
    from public.submissions s
    where s.status in ('recebido', 'em_analise', 'aguardando_revisao', 'aprovado')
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

-- Retenção: quais prints podem sair do Storage agora. Nunca devolve imagem de contribuição aberta.
--  regra 1: cancelado há ≥ retention_cancelled_days, recusado há ≥ retention_rejected_days, publicado há
--           ≥ retention_published_days (miniatura e dados já estão no git);
--  regra 2: se o que sobra passar de storage_budget_bytes, os finais mais antigos também saem (motivo 'orcamento').
create function public.storage_cleanup_candidates(p_now timestamptz default now(), p_limit integer default 1000)
returns table (image_id bigint, submission_id uuid, storage_path text, bytes integer,
               status public.submission_status, reason text)
language plpgsql stable security invoker set search_path = '' as $$
#variable_conflict use_column
declare s public.app_settings := private.settings();
begin
  if private.actor_kind() <> 'service' then raise exception 'apenas service role' using errcode = '42501'; end if;
  return query
  with vivos as (
    select i.id, i.submission_id, i.storage_path, i.bytes, sub.status,
           coalesce(case when sub.status = 'publicado' then sub.published_at end, sub.updated_at) as desde
      from public.submission_images i
      join public.submissions sub on sub.id = i.submission_id
     where i.purged_at is null
  ), regra as (
    select v.*, case
             when v.status = 'cancelado' and v.desde <= p_now - make_interval(days => s.retention_cancelled_days) then 'retencao_cancelado'
             when v.status = 'recusado'  and v.desde <= p_now - make_interval(days => s.retention_rejected_days)  then 'retencao_recusado'
             when v.status = 'publicado' and v.desde <= p_now - make_interval(days => s.retention_published_days) then 'retencao_publicado'
           end as motivo
      from vivos v
  ), excesso as (
    select greatest(0::bigint, coalesce(sum(r.bytes) filter (where r.motivo is null), 0) - s.storage_budget_bytes) as x
      from regra r
  ), orc as (
    select r.*, sum(r.bytes) over (order by r.desde, r.id rows unbounded preceding) as acum
      from regra r
     where r.motivo is null and r.status in ('publicado', 'recusado', 'cancelado')
  )
  select c.id, c.submission_id, c.storage_path, c.bytes, c.status, c.motivo
    from (select r.id, r.submission_id, r.storage_path, r.bytes, r.status, r.motivo, 0 as prio, r.desde
            from regra r where r.motivo is not null
          union all
          select o.id, o.submission_id, o.storage_path, o.bytes, o.status, 'orcamento', 1, o.desde
            from orc o, excesso e
           where e.x > 0 and o.acum - o.bytes < e.x) c
   order by c.prio, c.desde, c.id
   limit greatest(1, least(coalesce(p_limit, 1000), 5000));
end $$;

-- Depois que o pipeline apagou os arquivos pela API do Storage: marca as linhas (só de contribuições finais).
create function public.mark_images_purged(p_paths text[]) returns integer
language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  if private.actor_kind() <> 'service' then raise exception 'apenas service role' using errcode = '42501'; end if;
  update public.submission_images i
     set purged_at = now()
    from public.submissions s
   where s.id = i.submission_id
     and i.storage_path = any (p_paths)
     and i.purged_at is null
     and s.status in ('publicado', 'recusado', 'cancelado');
  get diagnostics n = row_count;
  return n;
end $$;

-- ───────────────────────── grants das funções (re)criadas ─────────────────────────
revoke execute on function public.my_submissions(), public.moderation_queue(),
  public.storage_cleanup_candidates(timestamptz, integer), public.mark_images_purged(text[])
  from public, anon, authenticated;
grant execute on function public.my_submissions(), public.moderation_queue() to authenticated, service_role;
grant execute on function public.storage_cleanup_candidates(timestamptz, integer), public.mark_images_purged(text[])
  to service_role;

-- ───────────────────────── rate limit de Storage por usuário (abuso do 1 GB) ─────────────────────────
-- Sem isto um usuário podia subir 20 envios × 5 imagens × 2 MB = 200 MB/dia. Agora: no máximo
-- max_images_per_day objetos por usuário em 24 h móveis (padrão 30 ≈ 60 MB no pior caso), além dos limites antigos.
alter table public.app_settings
  add column max_images_per_day integer not null default 30 check (max_images_per_day between 1 and 500);
grant update (max_images_per_day) on public.app_settings to authenticated;   -- RLS: só admin

create or replace function private.can_upload_submission_object(p_name text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare
  parts text[] := storage.foldername(p_name);
  uid uuid := auth.uid();
  sid uuid;
  n int;
  s public.app_settings := private.settings();
begin
  if uid is null or cardinality(parts) <> 2 or parts[1] <> uid::text then return false; end if;
  if parts[2] !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false; end if;
  sid := parts[2]::uuid;
  if not exists (select 1 from public.submissions sub
                 where sub.id = sid and sub.user_id = uid and sub.status = 'recebido') then
    return false;
  end if;
  select count(*) into n from storage.objects o
    where o.bucket_id = 'submissions' and o.name like uid::text || '/' || sid::text || '/%';
  if n >= s.max_images_per_submission then return false; end if;
  select count(*) into n from storage.objects o
    where o.bucket_id = 'submissions' and o.name like uid::text || '/%' and o.created_at > now() - interval '24 hours';
  return n < s.max_images_per_day;
end $$;
