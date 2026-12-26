// Gera supabase/tests/database/90_parity_fluxo.test.sql a partir de packages/contrib/src/fluxo.js:
//  - private.status_transitions == QUEM_PODE (mesmas linhas, nem mais nem menos)
//  - public.compute_eta(...) == estimarETA(...) em N casos pseudoaleatórios (semente fixa → arquivo estável)
//  - app_settings padrão == SLA_PADRAO / LIMITES_ENVIO
// Rodar depois de mudar fluxo.js:  node services/supabase/tests/gen_parity.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { QUEM_PODE, estimarETA, SLA_PADRAO, LIMITES_ENVIO, ESTADOS, RETENCAO_PADRAO } from "../../../packages/contrib/src/fluxo.js";

const N = 200;
let seed = 20261225;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = a => a[Math.floor(rnd() * a.length)];
const q = s => (s == null ? "null" : `'${s}'`);

const rows = Object.entries(QUEM_PODE).flatMap(([ator, m]) =>
  Object.entries(m).flatMap(([de, ps]) => ps.map(p => `('${de}','${p}','${ator}')`)));

const cases = [];
const base = Date.UTC(2026, 11, 20, 0, 0, 0);
for (let i = 0; i < N; i++) {
  const estado = pick(ESTADOS);
  // horários "redondos" (horas cheias) e quebrados, inclusive exatamente nas execuções
  const agora = new Date(base + Math.floor(rnd() * 30 * 24) * 3600e3 + (rnd() < 0.5 ? 0 : Math.floor(rnd() * 3600) * 1e3));
  const posicao = pick([1, 1, 2, 39, 40, 41, 80, 81, 120, 200, Math.floor(rnd() * 500) + 1]);
  const analisadoEm = estado === "aguardando_revisao" && rnd() < 0.8
    ? new Date(+agora - Math.floor(rnd() * 96) * 3600e3) : null;
  const eta = estimarETA({ estado, agora, posicao, analisadoEm });
  cases.push(`(${q(estado)}::public.submission_status, ${q(agora.toISOString())}::timestamptz, ${posicao}, ` +
             `${q(analisadoEm?.toISOString())}::timestamptz, ${q(eta?.toISOString())}::timestamptz)`);
}

const sql = `-- GERADO por services/supabase/tests/gen_parity.mjs — não editar à mão.
-- Paridade entre o banco e packages/contrib/src/fluxo.js.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(5);

select set_eq(
  $$select from_status::text, to_status::text, actor from private.status_transitions$$,
  $$values ${rows.join(", ")}$$,
  'private.status_transitions == QUEM_PODE');

select is(
  (select row(sla_run_hours_utc::int[], sla_capacity, sla_review_hours, sla_publish_hours,
              max_images_per_submission, max_bytes_per_image, max_submissions_per_day, allowed_mime_types)::text
   from public.app_settings),
  row(array[${[...SLA_PADRAO.execucoesUTC].sort((a, b) => a - b).join(",")}], ${SLA_PADRAO.capacidade}, ${SLA_PADRAO.revisaoHoras}, ${SLA_PADRAO.publicacaoHoras},
      ${LIMITES_ENVIO.imagensPorEnvio}, ${LIMITES_ENVIO.bytesImagem}, ${LIMITES_ENVIO.enviosPor24h},
      array[${LIMITES_ENVIO.tipos.map(t => `'${t}'`).join(",")}])::text,
  'app_settings padrão == SLA_PADRAO + LIMITES_ENVIO');

select is(
  (select row(retention_cancelled_days, retention_rejected_days, retention_published_days, storage_budget_bytes, max_images_per_day)::text
   from public.app_settings),
  row(${RETENCAO_PADRAO.canceladoDias}, ${RETENCAO_PADRAO.recusadoDias}, ${RETENCAO_PADRAO.publicadoDias}, ${RETENCAO_PADRAO.orcamentoBytes}::bigint, ${LIMITES_ENVIO.imagensPor24h})::text,
  'retenção do Storage == RETENCAO_PADRAO e imagens/24 h == LIMITES_ENVIO.imagensPor24h');

create temp table eta_cases (estado public.submission_status, agora timestamptz, posicao int, analisado timestamptz, esperado timestamptz);
insert into eta_cases values
  ${cases.join(",\n  ")};

select is((select count(*)::int from eta_cases), ${N}, '${N} casos gerados');
select is(
  (select count(*)::int from eta_cases
   where public.compute_eta(estado, agora, posicao, analisado) is distinct from esperado),
  0, 'compute_eta == estimarETA em ${N} casos');

select * from finish();
rollback;
`;
const out = fileURLToPath(new URL("../supabase/tests/database/90_parity_fluxo.test.sql", import.meta.url));
writeFileSync(out, sql);
console.log(`gerado ${out} (${rows.length} transições, ${N} casos de ETA)`);
