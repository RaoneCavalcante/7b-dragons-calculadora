// Passo 7 — devolve o resultado de cada contribuição ao Supabase (estado, motivo, resumo, pr_url, analisado_em),
// registra o evento de transição e RECALCULA posição/ETA de toda a fila (regra única: packages/contrib/src/fluxo.js).
// Uso: node services/pipeline/scripts/update-status.mjs <resultados.json> [--pr URL] [--run ID] [--dry-run]
import path from "node:path";
import { podeTransitar } from "../../../packages/contrib/src/fluxo.js";
import { config, lerJSON, args, PIPELINE } from "../lib/comum.mjs";
import { criarCliente, criarMock } from "../lib/supabase.mjs";

/**
 * resultados: [{ id, para:"aguardando_revisao"|"recusado"|"recebido", motivo?, resumo:{...}, payload? }]
 * A mensagem para o usuário (resumo.mensagem) vai para rejection_note (recusa) ou status_note (demais).
 * Toda contribuição chega aqui em "em_analise". Transição inválida não é gravada (vai para `erros`).
 */
export async function aplicarResultados(db, resultados, { runId, prUrl = null, versao = null, execucaoDb = null, agora = new Date() } = {}) {
  const feitos = [], erros = [];
  for (const r of resultados) {
    const ok = podeTransitar("em_analise", r.para, { motivo: r.motivo, ator: "pipeline" });
    if (!ok.ok) { erros.push({ id: r.id, msg: ok.msg }); continue; }
    const patch = { estado: r.para, resumo: { ...r.resumo, execucao: runId }, ...(execucaoDb ? { execucao_db: execucaoDb } : {}), ...(r.payload !== undefined ? { payload: r.payload } : {}) };
    if (r.para === "recusado") Object.assign(patch, { motivo_recusa: r.motivo, analisado_em: agora.toISOString() });
    if (r.para === "aguardando_revisao") Object.assign(patch, { pr_url: prUrl, analisado_em: agora.toISOString(), versao_dados: versao });
    let row = null;
    try { row = await db.transitar(r.id, "em_analise", patch); } catch (e) { erros.push({ id: r.id, msg: e.message }); continue; }
    if (!row) { erros.push({ id: r.id, msg: "não estava mais em em_analise (alterada por outro processo)" }); continue; }
    // O evento de auditoria (submission_events) é gravado pelo trigger do banco; o detalhe fica no log da execução.
    feitos.push({ id: r.id, para: r.para });
  }
  return { feitos, erros };
}

/**
 * Posição (1..n) só entre as que ainda esperam análise; ETA para todas as abertas. No banco real é a RPC
 * public.recompute_queue() (mesma regra de estimarETA, com teste de paridade no backend); no mock, o espelho em JS.
 */
export async function recalcularFila(db, { agora = new Date() } = {}) {
  await db.recalcularFila(agora);
  return db.listarFila();
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args(), cfg = config();
  const db = a["dry-run"] ? criarMock(lerJSON(path.join(PIPELINE, "fixtures/supabase-estado.json"))) : criarCliente({ cfg });
  const r = await aplicarResultados(db, lerJSON(a._[0]), { runId: a.run || "manual", prUrl: a.pr || null });
  const fila = await recalcularFila(db);
  console.log(JSON.stringify({ ...r, fila }, null, 1));
}
