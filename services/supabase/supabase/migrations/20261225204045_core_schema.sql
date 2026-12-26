-- calc9d — contribuições da comunidade: esquema base.
-- Espelha packages/contrib/src/fluxo.js (ESTADOS, QUEM_PODE, MOTIVOS_RECUSA, SLA_PADRAO, estimarETA).
-- Convenções: tabelas no schema public (expostas pela Data API, RLS em todas); helpers e funções de trigger no
-- schema private (NÃO exposto). Datas em timestamptz (UTC). Nenhum segredo aqui.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

-- ───────────────────────── tipos ─────────────────────────
create type public.submission_status as enum
  ('recebido', 'em_analise', 'aguardando_revisao', 'publicado', 'recusado', 'cancelado');
create type public.submission_kind as enum ('item', 'set', 'ornament', 'epithet', 'pet', 'correction');
create type public.user_role as enum ('user', 'moderator', 'admin');
create type public.rejection_reason as enum
  ('duplicado', 'ilegivel', 'nao_e_item', 'dados_conflitantes', 'imagem_impropria', 'outro');

-- ───────────────────────── configuração (linha única, pública: sem dados pessoais) ─────────────────────────
create table public.app_settings (
  id                        boolean primary key default true check (id),
  sla_run_hours_utc         smallint[] not null default '{9,21}'
                              check (cardinality(sla_run_hours_utc) between 1 and 24
                                     and 0 <= all (sla_run_hours_utc) and 23 >= all (sla_run_hours_utc)),
  sla_capacity              integer  not null default 40   check (sla_capacity > 0),
  sla_review_hours          integer  not null default 48   check (sla_review_hours >= 0),
  sla_publish_hours         integer  not null default 1    check (sla_publish_hours >= 0),
  max_images_per_submission integer  not null default 5    check (max_images_per_submission between 1 and 20),
  max_bytes_per_image       integer  not null default 2097152 check (max_bytes_per_image > 0),
  max_submissions_per_day   integer  not null default 20   check (max_submissions_per_day > 0),
  allowed_mime_types        text[]   not null default '{image/png,image/jpeg,image/webp}',
  updated_at                timestamptz not null default now()
);
insert into public.app_settings default values;
comment on table public.app_settings is 'Parâmetros do SLA/limites (espelho de SLA_PADRAO e LIMITES_ENVIO de fluxo.js). Linha única.';

-- ───────────────────────── perfis ─────────────────────────
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  role         public.user_role not null default 'user',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index profiles_staff_idx on public.profiles (role) where role <> 'user';
comment on table public.profiles is 'Contribuidores. role: user | moderator | admin (só admin/service role mudam).';

-- ───────────────────────── execuções do pipeline ─────────────────────────
create table public.pipeline_runs (
  id                uuid primary key default gen_random_uuid(),
  started_at        timestamptz not null default now(),
  finished_at       timestamptz,
  processed         integer not null default 0 check (processed >= 0),
  errors            integer not null default 0 check (errors >= 0),
  published_version text,
  log               text check (char_length(log) <= 200000),
  check (finished_at is null or finished_at >= started_at)
);
create index pipeline_runs_started_idx on public.pipeline_runs (started_at desc);

-- ───────────────────────── releases de dados (públicas) ─────────────────────────
create table public.data_releases (
  version         text primary key check (version ~ '^\d+\.\d+\.\d+$'),
  manifest        jsonb not null,
  manifest_sha256 text not null check (manifest_sha256 ~ '^[0-9a-f]{64}$'),
  published_at    timestamptz not null default now(),
  changelog       text check (char_length(changelog) <= 20000),
  pipeline_run_id uuid references public.pipeline_runs (id) on delete set null
);
create index data_releases_published_idx on public.data_releases (published_at desc);
create index data_releases_run_idx on public.data_releases (pipeline_run_id);

-- ───────────────────────── contribuições ─────────────────────────
create table public.submissions (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind                public.submission_kind not null,
  game_name_guess     text check (char_length(game_name_guess) <= 120),
  notes               text check (char_length(notes) <= 2000),
  lang                text not null default 'pt-BR' check (lang ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  payload             jsonb check (payload is null or pg_column_size(payload) <= 3145728),  -- calc9d-pacote opcional
  status              public.submission_status not null default 'recebido',
  queue_position      integer check (queue_position > 0),
  eta                 timestamptz,
  eta_reason          text check (char_length(eta_reason) <= 300),
  rejection_reason    public.rejection_reason,
  rejection_note      text check (char_length(rejection_note) <= 1000),
  duplicate_of        uuid references public.submissions (id) on delete set null,
  pipeline_run_id     uuid references public.pipeline_runs (id) on delete set null,
  result_pack_version text,
  pr_url              text check (pr_url ~ '^https://github\.com/'),
  analyzed_at         timestamptz,
  published_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  constraint submissions_rejection_needs_reason check (status <> 'recusado' or rejection_reason is not null),
  constraint submissions_duplicate_needs_reason check (duplicate_of is null or rejection_reason = 'duplicado'),
  constraint submissions_not_self_duplicate check (duplicate_of is distinct from id)
);
-- FK e consultas por dono (RLS + rate limit) / fila do pipeline (só estados abertos) / FKs
create index submissions_user_created_idx on public.submissions (user_id, created_at desc);
create index submissions_open_queue_idx on public.submissions (status, created_at)
  where status in ('recebido', 'em_analise', 'aguardando_revisao');
create index submissions_run_idx on public.submissions (pipeline_run_id);
create index submissions_duplicate_idx on public.submissions (duplicate_of);

create table public.submission_images (
  id            bigint generated always as identity primary key,
  submission_id uuid not null references public.submissions (id) on delete cascade,
  storage_path  text not null unique check (char_length(storage_path) <= 300),
  mime_type     text not null,
  width         integer not null check (width between 1 and 8192),
  height        integer not null check (height between 1 and 8192),
  bytes         integer not null check (bytes > 0),
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  created_at    timestamptz not null default now(),
  constraint submission_images_no_dup unique (submission_id, sha256)
);
create index submission_images_sha_idx on public.submission_images (sha256);  -- duplicados entre envios (pipeline)

create table public.submission_events (
  id            bigint generated always as identity primary key,
  submission_id uuid not null references public.submissions (id) on delete cascade,
  from_status   public.submission_status,
  to_status     public.submission_status not null,
  actor_id      uuid,
  actor_kind    text not null check (actor_kind in ('user', 'moderator', 'admin', 'pipeline', 'system')),
  note          text check (char_length(note) <= 1000),
  created_at    timestamptz not null default now()
);
create index submission_events_submission_idx on public.submission_events (submission_id, created_at);

-- ───────────────────────── transições permitidas (espelho de QUEM_PODE) ─────────────────────────
create table private.status_transitions (
  from_status public.submission_status not null,
  to_status   public.submission_status not null,
  actor       text not null check (actor in ('pipeline', 'moderador', 'usuario')),
  primary key (from_status, to_status, actor)
);
insert into private.status_transitions (from_status, to_status, actor) values
  ('recebido',           'em_analise',         'pipeline'),
  ('recebido',           'recusado',           'pipeline'),
  ('em_analise',         'aguardando_revisao', 'pipeline'),
  ('em_analise',         'recusado',           'pipeline'),
  ('em_analise',         'recebido',           'pipeline'),
  ('aguardando_revisao', 'publicado',          'pipeline'),
  ('aguardando_revisao', 'recusado',           'pipeline'),
  ('aguardando_revisao', 'em_analise',         'pipeline'),
  ('recebido',           'recusado',           'moderador'),
  ('em_analise',         'recusado',           'moderador'),
  ('aguardando_revisao', 'publicado',          'moderador'),
  ('aguardando_revisao', 'recusado',           'moderador'),
  ('aguardando_revisao', 'em_analise',         'moderador'),
  ('recebido',           'cancelado',          'usuario');
alter table private.status_transitions enable row level security;  -- defesa em profundidade (schema não exposto)

-- ───────────────────────── helpers ─────────────────────────
-- Quem está agindo, a partir das claims do JWT que a Data API grava em request.jwt.claims.
-- Sem claims: conexão direta ao banco (SQL editor, psql com senha, Actions com connection string) = 'service';
-- exceto se a sessão for do próprio PostgREST (authenticator), que nunca chega aqui sem claims.
create function private.actor_kind() returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  claims jsonb := nullif(current_setting('request.jwt.claims', true), '')::jsonb;
  r text;
  uid uuid;
begin
  if claims is null then
    if session_user::text in ('authenticator', 'anon', 'authenticated') then return 'anon'; end if;
    return 'service';
  end if;
  r := claims ->> 'role';
  if r = 'service_role' then return 'service'; end if;
  if r is distinct from 'authenticated' or coalesce((claims ->> 'is_anonymous')::boolean, false) then
    return 'anon';
  end if;
  uid := nullif(claims ->> 'sub', '')::uuid;
  if uid is null then return 'anon'; end if;
  select p.role::text into r from public.profiles p where p.id = uid;
  return case r when 'admin' then 'admin' when 'moderator' then 'moderator' else 'user' end;
end $$;

create function private.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.actor_kind() in ('moderator', 'admin', 'service')
$$;

create function private.settings() returns public.app_settings
language sql stable security definer set search_path = '' as $$
  select s from public.app_settings s where s.id
$$;

-- ───────────────────────── ETA (mesma regra de fluxo.js) ─────────────────────────
-- proximaExecucao: próxima hora de execução (UTC) estritamente depois de p_after.
create function public.next_pipeline_run(p_after timestamptz) returns timestamptz
language plpgsql stable set search_path = '' as $$
declare
  hrs smallint[] := (select array_agg(h order by h) from unnest((private.settings()).sla_run_hours_utc) h);
  base date := (p_after at time zone 'UTC')::date;
  d int; h smallint; c timestamptz;
begin
  for d in 0..2 loop
    foreach h in array hrs loop
      c := ((base + d)::timestamp + make_interval(hours => h)) at time zone 'UTC';
      if c > p_after then return c; end if;
    end loop;
  end loop;
  raise exception 'SLA sem horários de execução';
end $$;

-- estimarETA({estado, agora, posicao, analisadoEm}). Estados finais → null.
create function public.compute_eta(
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
  if p_status = 'aguardando_revisao' then
    return greatest(p_now, coalesce(p_analyzed_at, p_now) + make_interval(hours => s.sla_review_hours))
           + make_interval(hours => s.sla_publish_hours);
  end if;
  ex := case when p_status = 'em_analise' then p_now else public.next_pipeline_run(p_now) end;
  laps := greatest(0, ceil(greatest(1, coalesce(p_position, 1))::numeric / s.sla_capacity)::int - 1);
  for i in 1..laps loop ex := public.next_pipeline_run(ex); end loop;
  return ex + make_interval(hours => s.sla_review_hours + s.sla_publish_hours);
end $$;

-- ───────────────────────── triggers: perfis ─────────────────────────
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare nm text;
begin
  nm := left(btrim(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name',
                            new.raw_user_meta_data ->> 'user_name', '')), 40);
  if nm = '' then nm := 'jogador-' || left(new.id::text, 6); end if;
  insert into public.profiles (id, display_name) values (new.id, nm) on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.profiles_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.id <> old.id or new.created_at <> old.created_at then
    raise exception 'campo imutável' using errcode = '42501';
  end if;
  if new.role is distinct from old.role and private.actor_kind() not in ('admin', 'service') then
    raise exception 'só admin muda papel' using errcode = '42501';
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger profiles_guard before update on public.profiles
  for each row execute function private.profiles_guard();

-- ───────────────────────── triggers: contribuições ─────────────────────────
create function private.submissions_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a text := private.actor_kind();
  s public.app_settings := private.settings();
  n int;
begin
  if a = 'anon' then raise exception 'login necessário' using errcode = '42501'; end if;
  if a <> 'service' then
    new.user_id := auth.uid();
    -- usuário (e moderador enviando como contribuidor) sempre cria em "recebido", sem campos do pipeline
    new.status := 'recebido';
    new.rejection_reason := null; new.rejection_note := null; new.duplicate_of := null;
    new.pipeline_run_id := null; new.result_pack_version := null; new.pr_url := null;
    new.analyzed_at := null; new.published_at := null;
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
create trigger submissions_before_insert before insert on public.submissions
  for each row execute function private.submissions_before_insert();

create function private.submissions_before_update() returns trigger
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
        new.analyzed_at, new.published_at, new.payload, new.game_name_guess, new.lang)
       is distinct from
       (old.eta, old.eta_reason, old.queue_position, old.pipeline_run_id, old.result_pack_version, old.pr_url,
        old.analyzed_at, old.published_at, old.payload, old.game_name_guess, old.lang) then
      raise exception 'campo reservado ao pipeline' using errcode = '42501';
    end if;
    if new.notes is distinct from old.notes and not (is_owner and old.status = 'recebido') then
      raise exception 'notas só pelo autor e só em recebido' using errcode = '42501';
    end if;
    if a = 'user' and (new.rejection_reason, new.rejection_note, new.duplicate_of)
                      is distinct from (old.rejection_reason, old.rejection_note, old.duplicate_of) then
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
    if new.status = 'recusado' and new.rejection_reason is null then
      raise exception 'recusa precisa de motivo' using errcode = '23514';
    end if;
    if new.status = 'aguardando_revisao' then new.analyzed_at := coalesce(new.analyzed_at, now()); end if;
    if new.status = 'publicado' then new.published_at := coalesce(new.published_at, now()); end if;
    if new.status <> 'recebido' then new.queue_position := null; end if;
    new.eta := public.compute_eta(new.status, now(), coalesce(new.queue_position, 1), new.analyzed_at);
    if new.eta is null then new.eta_reason := null; end if;
  end if;
  new.updated_at := now();
  return new;
end $$;
create trigger submissions_before_update before update on public.submissions
  for each row execute function private.submissions_before_update();

-- trilha de auditoria (a tabela não tem insert para clientes)
create function private.submissions_audit() returns trigger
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
            case when new.status = 'recusado' then concat_ws(': ', new.rejection_reason::text, new.rejection_note) end);
  end if;
  return null;
end $$;
create trigger submissions_audit after insert or update of status on public.submissions
  for each row execute function private.submissions_audit();

-- ───────────────────────── triggers: imagens ─────────────────────────
create function private.submission_images_before_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a text := private.actor_kind();
  s public.app_settings := private.settings();
  sub public.submissions;
  n int;
begin
  select * into sub from public.submissions where id = new.submission_id for update;
  if not found then raise exception 'contribuição inexistente' using errcode = '23503'; end if;
  if a <> 'service' then
    if sub.user_id is distinct from auth.uid() then raise exception 'não é sua' using errcode = '42501'; end if;
    if sub.status <> 'recebido' then raise exception 'só em recebido' using errcode = '42501'; end if;
    if new.storage_path not like sub.user_id::text || '/' || sub.id::text || '/%' then
      raise exception 'caminho deve ser <uid>/<submission_id>/<arquivo>' using errcode = '42501';
    end if;
  end if;
  if new.mime_type <> all (s.allowed_mime_types) then
    raise exception 'tipo % não aceito', new.mime_type using errcode = '23514';
  end if;
  if new.bytes > s.max_bytes_per_image then
    raise exception 'imagem maior que % bytes', s.max_bytes_per_image using errcode = '23514';
  end if;
  select count(*) into n from public.submission_images where submission_id = new.submission_id;
  if n >= s.max_images_per_submission then
    raise exception 'no máximo % imagens por envio', s.max_images_per_submission using errcode = 'P0001';
  end if;
  new.created_at := now();
  return new;
end $$;
create trigger submission_images_before_insert before insert on public.submission_images
  for each row execute function private.submission_images_before_insert();

create function private.touch_settings() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end $$;
create trigger app_settings_touch before update on public.app_settings
  for each row execute function private.touch_settings();
