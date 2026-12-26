-- recompute_queue também reescreve a explicação do ETA (antes ficava o texto da agenda antiga).
create or replace function private.eta_texto(p_pos integer) returns text
language sql stable set search_path = '' as $$
  select format('fila: posição %s; %s; revisão %sh + publicação %sh',
                coalesce(p_pos, 1),
                case when cardinality(s.sla_run_hours_utc) = 24 then 'análise de hora em hora'
                     else 'execuções ' || array_to_string(s.sla_run_hours_utc, '/') || ' UTC' end,
                s.sla_review_hours, s.sla_publish_hours)
  from (select (private.settings()).*) s
$$;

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
         eta = public.compute_eta(q.status, p_now, coalesce(q.pos, 1)::int, q.analyzed_at),
         eta_reason = private.eta_texto(q.pos::int)
    from q
   where s.id = q.id
     and (s.queue_position is distinct from q.pos
          or s.eta is distinct from public.compute_eta(q.status, p_now, coalesce(q.pos, 1)::int, q.analyzed_at)
          or s.eta_reason is distinct from private.eta_texto(q.pos::int));
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function private.eta_texto(integer) from public, anon, authenticated;
grant execute on function private.eta_texto(integer) to service_role;

-- Envio novo: mesma explicação do ETA.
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
  new.eta_reason := case when new.eta is null then null else private.eta_texto(coalesce(new.queue_position, 1)) end;
  new.updated_at := now();
  return new;
end $$;
