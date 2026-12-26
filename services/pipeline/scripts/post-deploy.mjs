// Depois do deploy — ÚNICO passo que marca "publicado" (decisão de integração: o moderador aprova, o pós-deploy publica).
// Para cada contribuição em aguardando_revisao/aprovado com PR, confere no checkout que acabou de ir ao ar
// (packages/data do commit publicado) se o que ela trouxe está mesmo nos dados:
//   - novo            → o item proposto (proposta_id) existe no catálogo;
//   - melhoria_thumb  → o item existente tem miniatura;
//   - conflito        → o item do catálogo agora tem os valores propostos (alguém aplicou a correção no PR);
//   - duplicado       → não conta (não publica nada sozinho).
// Tudo no ar → publicado, com published_at, result_pack_version e published_item_id/name (botão "Abrir na
// calculadora"). Faltou algo → fica como está e aparece em `pendentes` (o moderador decide: aplicar ou recusar).
// Uso: node services/pipeline/scripts/post-deploy.mjs [--pr <URL>] [--versao 1.1.0] [--dados packages/data] [--dry-run]
//   Sem --pr e sem $PR_URLS: confere todas as que esperam deploy (seguro: só publica o que está no ar).
import path from "node:path";
import { podeTransitar } from "../../../packages/contrib/src/fluxo.js";
import { config, lerJSON, args, PIPELINE, RAIZ, efIguais } from "../lib/comum.mjs";
import { criarCliente, criarMock } from "../lib/supabase.mjs";
import { indiceCatalogo } from "./dedupe.mjs";
import { recalcularFila } from "./update-status.mjs";

/** O que a contribuição trouxe está no catálogo publicado? → { ok, item?:{id,nome}, motivo? } */
export function conferirNoAr(payload, indice) {
  const acoes = Array.isArray(payload?.acoes) ? payload.acoes : null;
  if (!acoes?.length) return { ok: false, motivo: "sem payload do pipeline (acoes)" };
  const relevantes = acoes.filter(a => a.acao !== "duplicado");
  if (!relevantes.length) return { ok: false, motivo: "só duplicados: nada a publicar" };
  let primeiro = null;
  for (const a of relevantes) {
    const prop = (payload.itens || []).find(i => i.id === (a.proposta_id || a.item_id));
    let vivo = null;
    if (a.acao === "novo") vivo = indice.porId.get(a.proposta_id || a.item_id);
    else if (a.acao === "melhoria_thumb") { const c = indice.porId.get(a.item_id); vivo = c?.thumb ? c : null; }
    else if (a.acao === "conflito") { const c = indice.porId.get(a.item_id); vivo = c && prop && (efIguais(c.ef, prop.ef) || (a.ef_completo && efIguais(c.ef, a.ef_completo))) ? c : null; }
    if (!vivo) return { ok: false, motivo: `${a.nome || a.item_id} (${a.acao}) ainda não está nos dados publicados` };
    primeiro ||= { id: vivo.id, nome: vivo.nome };
  }
  return { ok: true, item: primeiro };
}

export async function marcarPublicados(db, { prUrls = [], versao, agora = new Date(), dirDados = path.join(RAIZ, "packages/data") } = {}) {
  const indice = await indiceCatalogo(dirDados), feitos = [], pendentes = [];
  const vistas = new Set(), cands = [];
  for (const c of prUrls.length ? (await Promise.all(prUrls.map(u => db.porPR(u)))).flat() : await db.aguardandoDeploy())
    if (!vistas.has(c.id)) { vistas.add(c.id); cands.push(c); }
  for (const c of cands) {
    if (!podeTransitar(c.estado, "publicado", { ator: "pipeline" }).ok) continue;
    const v = conferirNoAr(c.payload, indice);
    if (!v.ok) { pendentes.push({ id: c.id, motivo: v.motivo }); continue; }
    const row = await db.transitar(c.id, c.estado, { estado: "publicado", publicado_em: agora.toISOString(), versao_dados: versao, item_publicado: v.item });
    if (!row) continue;   // mudou de estado no meio (moderador recusou/devolveu): respeita; o evento de auditoria é do trigger
    feitos.push(c.id);
  }
  return { feitos, pendentes, fila: await recalcularFila(db, { agora }) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args(), cfg = config();
  const dirDados = a.dados ? path.resolve(a.dados) : path.join(RAIZ, "packages/data");
  const versao = a.versao || lerJSON(path.join(dirDados, "manifest.json")).versao_dados;
  const prUrls = a.pr ? [a.pr] : String(process.env.PR_URLS || "").split(/\s+/).filter(u => /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/\d+$/.test(u));
  const db = a["dry-run"] ? criarMock(lerJSON(path.join(PIPELINE, "fixtures/supabase-estado.json"))) : criarCliente({ cfg });
  const r = await marcarPublicados(db, { prUrls, versao, dirDados });
  console.log(`publicadas: ${r.feitos.length} (${r.feitos.join(", ") || "—"}) · versão ${versao}`);
  for (const p of r.pendentes) console.log(`  pendente ${p.id}: ${p.motivo}`);
}
