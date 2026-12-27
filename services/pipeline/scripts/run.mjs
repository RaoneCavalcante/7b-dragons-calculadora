// Orquestrador do pipeline. A leitura dos prints (visão) é feita pela sessão Claude agendada ENTRE as duas fases:
//   node services/pipeline/scripts/run.mjs preparar   → reivindica pendentes e baixa prints para .trabalho/entrada/<id>/
//   (agente lê cada print e grava .trabalho/extracoes/<id>.json — formato em AGENT_PROMPT.md)
//   node services/pipeline/scripts/run.mjs concluir [--visual]  → concilia, grava pacote, valida, abre PR, devolve estados
//   node services/pipeline/scripts/run.mjs limpar [--simular]  → retenção dos prints no Storage (cleanup-storage.mjs)
//   node services/pipeline/scripts/run.mjs --dry-run  → as fases sobre as fixtures, sem rede, numa cópia temporária
//     (+ simulação do pós-deploy sobre a cópia, como se o PR tivesse sido mesclado, e do passo limpar)
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { spawnSync } from "node:child_process";
import { config, lerJSON, gravarJSON, args, PIPELINE, RAIZ, idExecucao, criarAuditoria } from "../lib/comum.mjs";
import { criarCliente, criarMock } from "../lib/supabase.mjs";
import { montarItem } from "../lib/item.mjs";
import { gerarThumb } from "../lib/thumb.mjs";
import { criarGit } from "../lib/git.mjs";
import { buscarPendentes } from "./fetch-pending.mjs";
import { indiceCatalogo, classificar, imagensRepetidas } from "./dedupe.mjs";
import { aplicarMudancas } from "./build-pack-change.mjs";
import { validar } from "./validate.mjs";
import { aplicarResultados, recalcularFila } from "./update-status.mjs";
import { marcarPublicados } from "./post-deploy.mjs";
import { limparStorage } from "./cleanup-storage.mjs";

const CAMINHOS_DADOS = ["packages/data"], CAMINHO_REVISOES = "services/pipeline/revisoes";

export async function preparar({ db, trabalho, agora, runId, cfg, auditoria }) {
  fs.mkdirSync(path.join(trabalho, "extracoes"), { recursive: true });
  const exec = await db.abrirExecucao({ execucao: runId, inicio: agora.toISOString(), estado: "rodando" });
  const pend = await buscarPendentes(db, { trabalho, agora, runId, execucaoDb: exec.id, cfg });
  auditoria.registrar("preparar", { execucao: runId, reivindicadas: pend.map(p => p.id) });
  gravarJSON(path.join(trabalho, "execucao.json"), { runId, execucaoDb: exec.id, inicio: agora.toISOString(), contribuicoes: pend.map(p => p.id) });
  return pend;
}

/** Decide o resultado de uma contribuição a partir da extração + conciliação. Puro (fácil de testar). */
export function decidir({ contrib, extracao, repetidas, analises }) {
  if (contrib.imagens.length === 0) return { para: "recusado", motivo: "ilegivel", resumo: { acao: "ilegivel", mensagem: "Nenhuma imagem válida (PNG/JPEG/WEBP até 2 MB). Envie de novo o print do tooltip." } };
  if (contrib.shaDivergente) return { para: "recusado", motivo: "dados_conflitantes", resumo: { acao: "dados_conflitantes", mensagem: "O arquivo recebido não confere com o que o app registrou no envio (sha256). Envie de novo pelo site." } };
  if (!extracao) return { para: "recebido", resumo: { erro: "sem extração nesta execução (o agente não leu) — volta para a fila" } };
  if (extracao.legivel === false) {
    const motivo = ["ilegivel", "nao_e_item", "imagem_impropria"].includes(extracao.motivo) ? extracao.motivo : "ilegivel";
    return { para: "recusado", motivo, resumo: { acao: motivo, mensagem: extracao.mensagem || "Não foi possível ler o print. Envie o tooltip inteiro, sem cortes, em resolução original (sem foto da tela)." } };
  }
  const todasRepetidas = contrib.imagens.length && contrib.imagens.every(i => repetidas[i.sha256]);
  if (todasRepetidas) return { para: "recusado", motivo: "duplicado", resumo: { acao: "duplicado", mensagem: "Este print já foi enviado antes.", contribuicao_original: repetidas[contrib.imagens[0].sha256] } };
  const itens = analises.map(a => ({ nome: a.item.nome, acao: a.acao, item_id: a.acao === "novo" ? a.item.id : a.existente?.id || a.item.id,
    pacote: a.existente?.pacote, diferencas: a.diferencas, problemas: a.problemas?.length ? a.problemas : undefined }));
  if (!itens.length) return { para: "recusado", motivo: "nao_e_item", resumo: { acao: "nao_e_item", mensagem: "Nenhum item reconhecido no print." } };
  if (itens.every(i => i.acao === "duplicado")) {
    return { para: "recusado", motivo: "duplicado", resumo: { acao: "duplicado", itens, mensagem: `Já está na ferramenta: ${itens.map(i => `${i.nome} (${i.item_id}, pacote ${i.pacote})`).join("; ")}.` } };
  }
  const acoes = new Set(itens.map(i => i.acao));
  const acao = acoes.has("novo") ? "novo" : acoes.has("melhoria_thumb") ? "melhoria_thumb" : "revisao";
  return { para: "aguardando_revisao", resumo: { acao, itens, mensagem: acao === "revisao" ? "Valores diferentes do catálogo: o moderador vai conferir antes de mudar algo." : "Item lido; aguardando aprovação do moderador." } };
}

/**
 * submissions.payload (formato calc9d-extracao v1): o que o pipeline leu, para a tela de moderação (extrair() em
 * apps/web/src/contrib/api.js lê itens[0] + sets) e para o pós-deploy conferir se o item foi ao ar (acoes[]).
 * null quando não houve item lido (ilegível, sem extração).
 */
export function montarPayload(analises) {
  if (!analises.length) return null;
  const sets = {};
  for (const a of analises) if (a.set && a.setId) sets[a.setId] = a.set;
  return { formato: "calc9d-extracao", versao: 1, itens: analises.map(a => a.item), sets,
    acoes: analises.map(a => ({ proposta_id: a.item.id, item_id: a.acao === "novo" ? a.item.id : a.existente?.id || a.item.id, nome: a.item.nome, acao: a.acao,
      pacote: a.existente?.pacote || null, convencao: a.convencao || undefined, diferencas: a.diferencas?.length ? a.diferencas : undefined,
      ef_completo: a.efCompleto || undefined })) };
}

export async function concluir({ db, trabalho, raiz, agora, runId, cfg, auditoria, dryRun = false, visual = false, git }) {
  const est = lerJSON(path.join(trabalho, "execucao.json")), dirDados = path.join(raiz, "packages/data");
  const branch = cfg.git.branchPrefixo + runId;
  // Branch da janela ANTES de escrever: reexecutar na mesma janela continua o mesmo PR (sem duplicar).
  if (!git.retomarSeExistir(branch)) git.prepararBranch(branch);
  const indice = await indiceCatalogo(dirDados), mudancas = [], revisoes = [], resultados = [];
  for (const id of est.contribuicoes) {
    const dir = path.join(trabalho, "entrada", id), contrib = lerJSON(path.join(dir, "contribuicao.json"));
    const fExt = path.join(trabalho, "extracoes", `${id}.json`), extracao = fs.existsSync(fExt) ? lerJSON(fExt) : null;
    const repetidas = await imagensRepetidas(db, contrib), analises = [];
    if (extracao?.legivel !== false) for (const x of extracao?.itens || []) {
      const m = montarItem(x, { contribuicaoId: id, catalogoSets: indice.sets, prefixo: cfg.pacote.prefixoItem });
      const baixa = (x.confianca ?? 1) < cfg.confiancaMinima || m.problemas.length;
      const c = baixa ? { acao: "conflito", diferencas: [{ chave: "leitura", lido: `confiança ${x.confianca ?? "?"}`, catalogo: m.problemas.join("; ") || null }] } : classificar(m.item, indice, { temThumb: !!x.icone, efAlternativos: [["scroll", m.efScroll], m.efCompleto] });
      let thumb = null;
      if (x.icone && ["novo", "melhoria_thumb"].includes(c.acao)) {
        const img = fs.readFileSync(path.join(dir, x.imagem || contrib.imagens[0].arquivo));
        thumb = await gerarThumb(img, x.icone, cfg.thumb);
      }
      if (c.acao === "novo") mudancas.push({ tipo: "novo", item: m.item, set: m.set, setId: m.setId, thumb, contribuicaoId: id });
      if (c.acao === "melhoria_thumb" && thumb) mudancas.push({ tipo: "melhoria_thumb", existente: c.existente, thumb, contribuicaoId: id });
      if (c.acao === "conflito") revisoes.push({ contribuicao: id, nome: m.item.nome, proposta: m.item, existente: c.existente || null, diferencas: c.diferencas, semRegra: m.semRegra });
      analises.push({ ...c, item: m.item, set: m.set, setId: m.setId, efCompleto: m.efCompleto, problemas: m.problemas, semRegra: m.semRegra });
    }
    const d = decidir({ contrib, extracao, repetidas, analises });
    d.payload = montarPayload(analises);
    if (d.para === "recebido" && contrib.tentativas >= cfg.limites.tentativasMax) Object.assign(d, { para: "recusado", motivo: "outro", resumo: { ...d.resumo, mensagem: "Falhou em várias execuções seguidas; o moderador foi avisado." } });
    resultados.push({ id, ...d, tentativas: contrib.tentativas });
    auditoria.registrar("decisao", { contribuicao: id, para: d.para, motivo: d.motivo || null, acao: d.resumo.acao, itens: analises.map(a => `${a.item.nome}: ${a.acao}`) });
  }

  // Mudança de dados + arquivo de revisões (conflitos nunca entram nos dados: vão para o PR como proposta)
  const mudanca = aplicarMudancas({ dirDados, mudancas, agora, runId, cfg });
  auditoria.registrar("pacote", { alterado: mudanca.alterado, pacote: mudanca.pacote, versao: mudanca.versao, arquivos: mudanca.arquivos, conflitos: mudanca.conflitos });
  if (revisoes.length) gravarJSON(path.join(raiz, CAMINHO_REVISOES, `${runId}.json`), { execucao: runId, gerado_em: agora.toISOString(), revisoes });
  const precisaPR = mudanca.alterado || revisoes.length > 0;

  // Portões
  let validacao = { ok: true, etapas: [] };
  if (precisaPR) { // No --dry-run o catálogo da cópia está recuado (sem novos-dez2026), então só o validador de dados faz sentido ali;
    // a suíte completa e o smoke visual rodam na execução real (no checkout) e de novo no CI do PR (pipeline-checks.yml).
    validacao = validar({ raiz, rapido: dryRun, visual }); auditoria.registrar("validacao", { ok: validacao.ok, etapas: validacao.etapas.map(e => `${e.ok ? "ok" : "FALHA"} ${e.nome}`) }); }

  let prUrl = null;
  if (precisaPR && !validacao.ok) {
    // Falhou: descarta a mudança e devolve tudo o que ia para revisão à fila (nova tentativa na próxima execução).
    if (!dryRun) git.descartar([...CAMINHOS_DADOS, CAMINHO_REVISOES]);
    for (const r of resultados) if (r.para === "aguardando_revisao") Object.assign(r, r.tentativas >= cfg.limites.tentativasMax
      ? { para: "recusado", motivo: "outro", resumo: { ...r.resumo, mensagem: "A atualização gerada não passou na validação várias vezes; o moderador vai cadastrar manualmente." } }
      : { para: "recebido", resumo: { ...r.resumo, erro: "validação falhou; nova tentativa na próxima execução" } });
  } else if (precisaPR) {
    const corpo = corpoPR({ runId, mudanca, revisoes, resultados, validacao });
    git.commitar(`dados(comunidade): execução ${runId} — ${mudancas.filter(m => m.tipo === "novo").length} novo(s), ${revisoes.length} p/ revisão`, [...CAMINHOS_DADOS, ...(revisoes.length ? [CAMINHO_REVISOES] : [])]);
    git.push(branch);
    prUrl = git.abrirOuAtualizarPR({ branch, titulo: `Dados da comunidade — ${runId} (v${mudanca.versao})`, corpo, rotulos: cfg.git.rotulos });
    const baixoRisco = cfg.auto_merge_baixo_risco && !revisoes.length && mudancas.every(m => m.tipo === "novo") && validacao.etapas.length >= 2;
    if (baixoRisco) git.autoMerge(prUrl);
    auditoria.registrar("pr", { url: prUrl, branch, auto_merge: !!baixoRisco });
  }

  const status = await aplicarResultados(db, resultados, { runId, prUrl, versao: mudanca.alterado ? mudanca.versao : null, execucaoDb: est.execucaoDb, agora });
  const fila = await recalcularFila(db, { agora });
  const resumo = { execucao: runId, analisadas: resultados.length, novos: mudancas.filter(m => m.tipo === "novo").length, revisoes: revisoes.length,
    recusadas: resultados.filter(r => r.para === "recusado").length, devolvidas: resultados.filter(r => r.para === "recebido").length,
    versao_dados: mudanca.versao, pr_url: prUrl, validacao_ok: validacao.ok, erros: status.erros };
  await db.fecharExecucao(est.execucaoDb, { fim: new Date(Math.max(Date.now(), +agora)).toISOString(), analisadas: resumo.analisadas, erros: status.erros.length + (validacao.ok ? 0 : 1), versao: null, resumo: { ...resumo, estado: validacao.ok ? "ok" : "falha_validacao", decisoes: resultados.map(r => ({ id: r.id, para: r.para, motivo: r.motivo || null, acao: r.resumo.acao, itens: r.resumo.itens })) } });
  auditoria.registrar("fim", resumo);
  return { resumo, resultados, mudanca, revisoes, validacao, fila, comandosGit: git.comandos };
}

function corpoPR({ runId, mudanca, revisoes, resultados, validacao }) {
  const L = [`Execução agendada **${runId}** do pipeline de contribuições.`, "", `Versão de dados: **${mudanca.versao}** · pacote \`${mudanca.pacote}\``, ""];
  const novos = resultados.filter(r => r.resumo.acao === "novo" || r.resumo.acao === "melhoria_thumb");
  if (novos.length) { L.push("### Itens adicionados"); for (const r of novos) for (const i of r.resumo.itens.filter(i => i.acao !== "duplicado")) L.push(`- ${i.nome} → \`${i.item_id}\` (${i.acao}) — contribuição \`${r.id}\``); L.push(""); }
  if (revisoes.length) { L.push("### ⚠ Para revisão (NÃO aplicado aos dados)", `Proposta completa em \`services/pipeline/revisoes/${runId}.json\`.`);
    for (const v of revisoes) L.push(`- ${v.nome} (contribuição \`${v.contribuicao}\`)${v.existente ? ` × catálogo \`${v.existente.id}\` (${v.existente.pacote})` : ""}: ${v.diferencas.map(d => `${d.chave} lido ${d.lido} / catálogo ${d.catalogo}`).join("; ")}`); L.push(""); }
  const rec = resultados.filter(r => r.para === "recusado");
  if (rec.length) { L.push("### Recusadas nesta execução"); for (const r of rec) L.push(`- \`${r.id}\`: ${r.motivo} — ${r.resumo.mensagem}`); L.push(""); }
  L.push("### Portões", ...validacao.etapas.map(e => `- ${e.ok ? "✅" : "❌"} ${e.nome}`), "", "Revise os valores contra os prints (links privados no painel do moderador). Merge = publica no próximo deploy.");
  return L.join("\n");
}

// ---------------------------------------------------------------- CLI
async function main() {
  const a = args(), cfg = config(), fase = a._[0] || (a["dry-run"] ? "tudo" : null);
  if (!fase) { console.error("uso: run.mjs preparar | concluir [--visual] | limpar [--simular] | --dry-run [--manter]"); process.exit(2); }
  const agora = a.agora ? new Date(a.agora) : a["dry-run"] ? new Date("2026-12-25T21:05:00Z") : new Date();
  const runId = a.run || idExecucao(agora, cfg.sla.execucoesUTC);
  if (!a["dry-run"]) {
    const trabalho = path.resolve(a.trabalho || path.join(PIPELINE, ".trabalho")), db = criarCliente({ cfg });
    const auditoria = criarAuditoria(path.join(trabalho, `auditoria-${runId}.jsonl`));
    if (fase === "preparar") { const p = await preparar({ db, trabalho, agora, runId, cfg, auditoria }); console.log(`execução ${runId}: ${p.length} contribuição(ões) em ${trabalho}/entrada`); return; }
    if (fase === "limpar") { const r = await limparStorage(db, { simular: !!a.simular }); auditoria.registrar("limpar", r); console.log(JSON.stringify(r)); return; }
    if (fase === "concluir") { const r = await concluir({ db, trabalho, raiz: RAIZ, agora, runId, cfg, auditoria, visual: !!a.visual, git: criarGit({ raiz: RAIZ, base: cfg.git.base }) }); console.log(JSON.stringify(r.resumo, null, 1)); process.exit(r.validacao.ok ? 0 : 1); }
    throw new Error(`fase desconhecida: ${fase}`);
  }
  // ---- dry-run: cópia temporária de packages/, banco em memória, extrações das fixtures, git só registrado
  const fx = path.join(PIPELINE, "fixtures"), cen = lerJSON(path.join(fx, "cenario.json"));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "calc9d-pipeline-")), raiz = path.join(tmp, "repo"), antes = path.join(tmp, "antes");
  // Cópia mínima (pacotes, scripts, pipeline) — sem node_modules/dist.
  for (const d of ["packages", "scripts", "services/pipeline", "package.json"]) fs.cpSync(path.join(RAIZ, d), path.join(raiz, d), { recursive: true, filter: s => !/node_modules|\.trabalho/.test(s) });
  fs.symlinkSync(path.join(RAIZ, "node_modules"), path.join(raiz, "node_modules"));
  podarCatalogo(path.join(raiz, "packages/data"), cen.catalogo?.remover_pacotes || []);
  fs.cpSync(path.join(raiz, "packages/data"), path.join(antes, "packages/data"), { recursive: true });
  const trabalho = path.join(tmp, "trabalho"), auditoria = criarAuditoria(path.join(tmp, `auditoria-${runId}.jsonl`));
  const db = criarMock(lerJSON(path.join(fx, "supabase-estado.json")), { dirImagens: path.join(fx, "imagens"), sla: cfg.sla, agora: () => agora });
  const git = criarGit({ raiz, dryRun: true, base: cfg.git.base });
  const pend = await preparar({ db, trabalho, agora, runId, cfg, auditoria });
  for (const p of pend) { const f = path.join(fx, "extracoes", `${p.id}.json`); if (fs.existsSync(f)) fs.copyFileSync(f, path.join(trabalho, "extracoes", `${p.id}.json`)); }
  const r = await concluir({ db, trabalho, raiz, agora, runId, cfg, auditoria, dryRun: true, git });
  // Simulação do pós-deploy: a cópia já tem a mudança aplicada, como a main depois do merge. Banco clonado (não altera o relatório).
  const dbPos = criarMock(db.db, { sla: cfg.sla, agora: () => agora });
  const pos = await marcarPublicados(dbPos, { prUrls: [], versao: r.mudanca.versao, agora, dirDados: path.join(raiz, "packages/data") });
  const posDeploy = { publicadas: pos.feitos.map(id => ({ id, fixture: cen._ids?.[id], item: dbPos.db.submissions.find(s => s.id === id)?.published_item_id })), pendentes: pos.pendentes.map(p => ({ ...p, fixture: cen._ids?.[p.id] })) };
  const limpeza = await limparStorage(db, { simular: true });
  const diff = spawnSync("diff", ["-ruN", "--exclude=*.webp", "antes/packages/data", "repo/packages/data"], { cwd: tmp, encoding: "utf8" }).stdout;
  const novasThumbs = r.mudanca.arquivos.filter(f => f.endsWith(".webp"));
  fs.writeFileSync(path.join(tmp, "mudanca.diff"), diff);
  const relatorio = { ...r.resumo, temporario: tmp, novas_miniaturas: novasThumbs, pos_deploy: posDeploy, limpeza,
    estados: db.db.submissions.map(c => ({ id: c.id, fixture: cen._ids?.[c.id], status: c.status, rejection_reason: c.rejection_reason, acao: r.resultados.find(x => x.id === c.id)?.resumo.acao || null,
      mensagem: c.rejection_note || c.status_note || null, payload_itens: c.payload?.itens?.map(i => i.nome) || null, duplicate_of: c.duplicate_of, pr_url: c.pr_url, result_pack_version: c.result_pack_version, queue_position: c.queue_position, eta: c.eta, analyzed_at: c.analyzed_at })),
    eventos: db.db.submission_events.map(e => `${cen._ids?.[e.submission_id] || e.submission_id}: ${e.from_status} → ${e.to_status}${e.note ? " (" + e.note + ")" : ""}`),
    execucao_db: db.db.pipeline_runs.map(p => ({ ...p, log: JSON.parse(p.log || "null") })), comandos_git: r.comandosGit, validacao: r.validacao.etapas.map(e => ({ nome: e.nome, ok: e.ok, resumo: e.resumo })) };
  gravarJSON(path.join(tmp, "relatorio.json"), relatorio);
  if (a.json) { console.log(JSON.stringify({ ...relatorio, diff }, null, 1)); }
  else {
    console.log(`\n=== DRY-RUN ${runId} (sem rede; cópia em ${tmp}) ===`);
    for (const e of relatorio.estados) console.log(`• ${e.fixture || e.id}: ${e.status}${e.rejection_reason ? `/${e.rejection_reason}` : ""} [${e.acao || "—"}] ${e.eta ? "ETA " + e.eta : ""}\n    ${e.mensagem || ""}`);
    console.log(`\nPortões: ${relatorio.validacao.map(v => (v.ok ? "✔ " : "✖ ") + v.nome).join(" | ")}`);
    console.log(`Versão de dados: ${r.resumo.versao_dados} · PR: ${r.resumo.pr_url}\nMiniaturas novas: ${novasThumbs.join(", ") || "—"}`);
    console.log(`Pós-deploy simulado (após merge): publicadas ${posDeploy.publicadas.map(p => `${p.fixture} → ${p.item}`).join(", ") || "—"}; pendentes ${posDeploy.pendentes.map(p => `${p.fixture}: ${p.motivo}`).join("; ") || "—"}`);
    console.log(`Limpeza do Storage (simulada): ${limpeza.candidatos} candidato(s)`);
    console.log(`\nComandos git/gh (não executados):\n  ${r.comandosGit.join("\n  ")}`);
    console.log(`\n--- diff de packages/data (sem binários) ---\n${diff}`);
  }
  if (!a.manter) { /* a cópia fica em /tmp para inspeção; o SO limpa */ }
  return relatorio;
}

/** Só no dry-run: tira pacotes do manifest da cópia para simular o catálogo de uma data anterior. */
function podarCatalogo(dirDados, ids) {
  if (!ids.length) return;
  const f = path.join(dirDados, "manifest.json"), man = lerJSON(f);
  man.pacotes = man.pacotes.filter(p => !ids.includes(p.id)); gravarJSON(f, man);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch(e => { console.error("✖", e.message); process.exit(1); });
