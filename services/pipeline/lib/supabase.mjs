// Acesso ao Supabase pelo pipeline: PostgREST + Storage via fetch (sem dependências).
// Esquema real: services/supabase/supabase/migrations/*.sql — tabelas submissions, submission_images,
// submission_events (só trigger grava), pipeline_runs; bucket privado "submissions"; RPC recompute_queue().
// Usa a SERVICE ROLE — só existe no cofre de segredos do ambiente agendado (nunca no repositório nem no site).
// O pipeline trabalha com nomes internos em português; `paraColunas`/`paraInterno` fazem a tradução nos dois sentidos.
// `criarMock` implementa o mesmo contrato em memória (com o comportamento dos triggers) para o --dry-run e os testes.
import fs from "node:fs"; import path from "node:path";
import { estimarETA, podeTransitar, SLA_PADRAO, ABERTOS, FINAIS, RETENCAO_PADRAO } from "../../../packages/contrib/src/fluxo.js";

const AGUARDANDO_DEPLOY = ["aguardando_revisao", "aprovado"];
const corta = (s, n) => (s == null ? null : String(s).slice(0, n));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Linha de submissions (+ imagens) → registro interno do pipeline. */
export function paraInterno(row) {
  return { id: row.id, criado_em: row.created_at, estado: row.status, analisado_em: row.analyzed_at, pr_url: row.pr_url,
    observacao: row.notes || null, nome_sugerido: row.game_name_guess || null, tipo_envio: row.kind,
    imagens: (row.submission_images || row.imagens || []).map(i => ({ caminho_storage: i.storage_path, sha256: i.sha256, bytes: i.bytes, mime_type: i.mime_type, largura: i.width, altura: i.height })) };
}

/** Patch interno → colunas de submissions. A mensagem para o usuário vai em rejection_note (recusa) ou status_note. */
export function paraColunas(p) {
  const c = {};
  if (p.estado !== undefined) c.status = p.estado;
  if (p.motivo_recusa !== undefined) c.rejection_reason = p.motivo_recusa;
  if (p.resumo?.mensagem !== undefined) { if (p.estado === "recusado") c.rejection_note = corta(p.resumo.mensagem, 1000); else c.status_note = corta(p.resumo.mensagem, 1000); }
  if (p.resumo?.contribuicao_original && UUID.test(p.resumo.contribuicao_original)) c.duplicate_of = p.resumo.contribuicao_original;
  if (p.pr_url !== undefined) c.pr_url = p.pr_url;
  if (p.analisado_em !== undefined) c.analyzed_at = p.analisado_em;
  if (p.publicado_em !== undefined) c.published_at = p.publicado_em;
  if (p.versao_dados !== undefined) c.result_pack_version = p.versao_dados;
  if (p.execucao_db !== undefined) c.pipeline_run_id = p.execucao_db;
  if (p.posicao_fila !== undefined) c.queue_position = p.posicao_fila;
  if (p.eta !== undefined) c.eta = p.eta;
  if (p.payload !== undefined) c.payload = p.payload;
  if (p.item_publicado !== undefined) { c.published_item_id = p.item_publicado?.id ?? null; c.published_item_name = corta(p.item_publicado?.nome, 160); }
  return c;
}

/** Cliente real. env: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY. `fetchImpl` permite injetar um fetch falso nos testes. */
export function criarCliente({ url = process.env.SUPABASE_URL, chave = process.env.SUPABASE_SERVICE_ROLE_KEY, cfg = {}, fetchImpl = globalThis.fetch } = {}) {
  if (!url || !chave) throw new Error("SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY são obrigatórios fora do --dry-run (secrets do ambiente agendado)");
  if (!/^https:\/\//.test(url)) throw new Error("SUPABASE_URL precisa ser https");
  const base = url.replace(/\/$/, ""), bucket = cfg.bucket || "submissions";
  const H = (extra = {}) => ({ apikey: chave, Authorization: `Bearer ${chave}`, "Content-Type": "application/json", ...extra });
  async function rest(metodo, caminho, corpo, extra) {
    const r = await fetchImpl(`${base}/rest/v1/${caminho}`, { method: metodo, headers: H(extra), body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    if (!r.ok) throw new Error(`Supabase ${metodo} ${caminho.split("?")[0]} → HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
    const txt = await r.text(); return txt ? JSON.parse(txt) : null;
  }
  const enc = encodeURIComponent, IMG = "submission_images(storage_path,sha256,bytes,mime_type,width,height)";
  return {
    tipo: "supabase",
    listarPendentes: async lim => (await rest("GET", `submissions?status=eq.recebido&order=created_at.asc,id.asc&limit=${lim}&select=id,created_at,status,notes,game_name_guess,kind,analyzed_at,pr_url,${IMG}`)).map(paraInterno),
    // Transição otimista: só muda se a linha ainda estiver no estado esperado (duas execuções nunca pegam a mesma).
    async transitar(id, de, patch) {
      const rows = await rest("PATCH", `submissions?id=eq.${enc(id)}&status=eq.${enc(de)}`, paraColunas(patch), { Prefer: "return=representation" });
      return rows?.[0] ? paraInterno(rows[0]) : null;
    },
    atualizar: (id, patch) => rest("PATCH", `submissions?id=eq.${enc(id)}`, paraColunas(patch), { Prefer: "return=minimal" }),
    registrarEvento: async () => {},   // submission_events é gravada só pelo trigger private.submissions_audit
    async falhasAnteriores(id) {       // quantas vezes a contribuição voltou de em_analise para recebido
      return (await rest("GET", `submission_events?submission_id=eq.${enc(id)}&from_status=eq.em_analise&to_status=eq.recebido&select=id`)).length;
    },
    hashesConhecidos: async shas => shas.length ? (await rest("GET", `submission_images?sha256=in.(${shas.map(enc).join(",")})&select=submission_id,sha256`)).map(r => ({ contribuicao_id: r.submission_id, sha256: r.sha256 })) : [],
    async baixarImagem(caminho) {
      const r = await fetchImpl(`${base}/storage/v1/object/authenticated/${bucket}/${caminho.split("/").map(enc).join("/")}`, { headers: { apikey: chave, Authorization: `Bearer ${chave}` } });
      if (!r.ok) throw new Error(`Storage GET ${caminho} → HTTP ${r.status}`);
      return Buffer.from(await r.arrayBuffer());
    },
    recalcularFila: async () => rest("POST", "rpc/recompute_queue", {}),   // mesma regra de estimarETA (teste de paridade no backend)
    listarFila: async () => (await rest("GET", `submissions?status=in.(${ABERTOS.join(",")})&order=created_at.asc,id.asc&select=id,status,created_at,analyzed_at,queue_position,eta`))
      .map(r => ({ id: r.id, estado: r.status, criado_em: r.created_at, analisado_em: r.analyzed_at, posicao_fila: r.queue_position, eta: r.eta })),
    abrirExecucao: async row => (await rest("POST", "pipeline_runs", { started_at: row.inicio }, { Prefer: "return=representation" }))?.[0] || row,
    fecharExecucao: (id, p) => rest("PATCH", `pipeline_runs?id=eq.${enc(id)}`, { finished_at: p.fim, processed: p.analisadas, errors: p.erros, published_version: p.versao || null, log: corta(JSON.stringify(p.resumo), 200000) }, { Prefer: "return=minimal" }),
    // Pós-deploy: abertas que esperam o deploy (aguardando_revisao/aprovado com PR), com o payload para conferir no ar.
    porPR: async prUrl => (await rest("GET", `submissions?pr_url=eq.${enc(prUrl)}&status=in.(${AGUARDANDO_DEPLOY.join(",")})&select=id,status,payload`)).map(r => ({ id: r.id, estado: r.status, payload: r.payload })),
    aguardandoDeploy: async () => (await rest("GET", `submissions?pr_url=not.is.null&status=in.(${AGUARDANDO_DEPLOY.join(",")})&order=created_at.asc&select=id,status,payload,pr_url`)).map(r => ({ id: r.id, estado: r.status, payload: r.payload, pr_url: r.pr_url })),
    // Retenção do Storage (public.storage_cleanup_candidates / mark_images_purged) + remoção pela API do Storage.
    candidatosLimpeza: async (lim = 500) => rest("POST", "rpc/storage_cleanup_candidates", { p_limit: lim }),
    async apagarArquivos(caminhos) {
      if (!caminhos.length) return [];
      const r = await fetchImpl(`${base}/storage/v1/object/${bucket}`, { method: "DELETE", headers: H(), body: JSON.stringify({ prefixes: caminhos }) });
      if (!r.ok) throw new Error(`Storage DELETE → HTTP ${r.status}: ${(await r.text()).slice(0, 300)}`);
      const txt = await r.text(); return (txt ? JSON.parse(txt) : []).map(o => o.name).filter(Boolean);
    },
    marcarApagadas: async caminhos => caminhos.length ? rest("POST", "rpc/mark_images_purged", { p_paths: caminhos }) : 0,
  };
}

/**
 * Mock em memória com o MESMO esquema do banco real (submissions, submission_images, submission_events, pipeline_runs)
 * e o comportamento dos triggers: valida transição para o ator "pipeline", exige motivo na recusa, grava analyzed_at /
 * published_at, zera queue_position fora de recebido, recalcula eta e grava o evento de auditoria.
 */
export function criarMock(estado, { dirImagens, sla = SLA_PADRAO, agora = () => new Date() } = {}) {
  const db = structuredClone(estado);
  for (const k of ["submissions", "submission_images", "submission_events", "pipeline_runs"]) db[k] ||= [];
  const chamadas = [], log = (op, a) => chamadas.push({ op, ...a });
  const porData = (a, b) => String(a.created_at).localeCompare(String(b.created_at)) || String(a.id).localeCompare(String(b.id));
  const comImagens = s => ({ ...s, submission_images: db.submission_images.filter(i => i.submission_id === s.id) });
  function aplicar(s, cols) {
    const antes = s.status, t = agora();
    if (cols.status && cols.status !== antes) {
      const ok = podeTransitar(antes, cols.status, { motivo: cols.rejection_reason ?? s.rejection_reason, ator: "pipeline" });
      if (!ok.ok) throw new Error(`trigger: ${ok.msg}`);
    }
    const notaAntes = s.status_note ?? null, analisadoAntes = s.analyzed_at ?? null;
    Object.assign(s, cols);
    if (cols.status && cols.status !== antes) {
      if ((s.status_note ?? null) === notaAntes) s.status_note = null;          // nota do estado anterior some (trigger)
      if (s.status === "aguardando_revisao" && (s.analyzed_at ?? null) === analisadoAntes) s.analyzed_at = t.toISOString();
      if (s.status === "publicado") s.published_at ||= t.toISOString();
      if (s.status !== "recebido") s.queue_position = null;
      const eta = estimarETA({ estado: s.status, agora: t, posicao: s.queue_position || 1, analisadoEm: s.analyzed_at, sla });
      s.eta = eta ? eta.toISOString() : null; if (!eta) s.eta_reason = null;
      db.submission_events.push({ submission_id: s.id, from_status: antes, to_status: s.status, actor_kind: "pipeline", note: s.status === "recusado" ? [s.rejection_reason, s.rejection_note].filter(Boolean).join(": ") : s.status_note || null, created_at: t.toISOString() });
    }
    s.updated_at = t.toISOString();
  }
  return {
    tipo: "mock", db, chamadas,
    async listarPendentes(lim) { log("listarPendentes", { lim }); return db.submissions.filter(s => s.status === "recebido").sort(porData).slice(0, lim).map(s => paraInterno(comImagens(s))); },
    async transitar(id, de, patch) {
      const s = db.submissions.find(x => x.id === id); log("transitar", { id, de, para: patch.estado });
      if (!s || s.status !== de) return null; aplicar(s, paraColunas(patch)); return paraInterno(comImagens(s));
    },
    async atualizar(id, patch) { const s = db.submissions.find(x => x.id === id); log("atualizar", { id }); if (s) aplicar(s, paraColunas(patch)); },
    async registrarEvento() {},
    async falhasAnteriores(id) { return db.submission_events.filter(e => e.submission_id === id && e.from_status === "em_analise" && e.to_status === "recebido").length; },
    async hashesConhecidos(shas) { return db.submission_images.filter(i => shas.includes(i.sha256)).map(i => ({ contribuicao_id: i.submission_id, sha256: i.sha256 })); },
    async baixarImagem(caminho) { log("baixarImagem", { caminho }); return fs.readFileSync(path.join(dirImagens, path.basename(caminho))); },
    async recalcularFila(t = agora()) {   // espelho de public.recompute_queue()
      let pos = 0, n = 0;
      for (const s of db.submissions.filter(x => ABERTOS.includes(x.status)).sort(porData)) {
        const p = s.status === "recebido" ? ++pos : null, eta = estimarETA({ estado: s.status, agora: t, posicao: p || 1, analisadoEm: s.analyzed_at, sla })?.toISOString() || null;
        if (s.queue_position !== p || s.eta !== eta) { s.queue_position = p; s.eta = eta; n++; }
      }
      return n;
    },
    async listarFila() { return db.submissions.filter(s => ABERTOS.includes(s.status)).sort(porData).map(s => ({ id: s.id, estado: s.status, criado_em: s.created_at, analisado_em: s.analyzed_at, posicao_fila: s.queue_position, eta: s.eta })); },
    async abrirExecucao(row) { const r = { id: `00000000-0000-4000-8000-${String(db.pipeline_runs.length + 1).padStart(12, "0")}`, started_at: row.inicio, finished_at: null, processed: 0, errors: 0, published_version: null, log: null }; db.pipeline_runs.push(r); return r; },
    async fecharExecucao(id, p) { Object.assign(db.pipeline_runs.find(e => e.id === id) || {}, { finished_at: p.fim, processed: p.analisadas, errors: p.erros, published_version: p.versao || null, log: JSON.stringify(p.resumo) }); },
    async porPR(prUrl) { return db.submissions.filter(s => s.pr_url === prUrl && AGUARDANDO_DEPLOY.includes(s.status)).map(s => ({ id: s.id, estado: s.status, payload: s.payload ?? null })); },
    async aguardandoDeploy() { return db.submissions.filter(s => s.pr_url && AGUARDANDO_DEPLOY.includes(s.status)).sort(porData).map(s => ({ id: s.id, estado: s.status, payload: s.payload ?? null, pr_url: s.pr_url })); },
    // espelho de public.storage_cleanup_candidates(): mesma regra (retenção por estado + orçamento), nunca abertas
    async candidatosLimpeza(lim = 500, { t = agora(), ret = RETENCAO_PADRAO } = {}) {
      const D = 86400e3, vivos = db.submission_images.filter(i => !i.purged_at).map(i => { const s = db.submissions.find(x => x.id === i.submission_id) || {};
        return { image_id: i.id, submission_id: i.submission_id, storage_path: i.storage_path, bytes: i.bytes, status: s.status, desde: new Date((s.status === "publicado" && s.published_at) || s.updated_at || s.created_at) }; });
      const dias = { cancelado: ret.canceladoDias, recusado: ret.recusadoDias, publicado: ret.publicadoDias };
      const regra = vivos.map(v => ({ ...v, reason: dias[v.status] && v.desde <= new Date(+t - dias[v.status] * D) ? `retencao_${v.status}` : null }));
      let excesso = regra.filter(r => !r.reason).reduce((a, r) => a + r.bytes, 0) - ret.orcamentoBytes, acum = 0;
      const orc = excesso > 0 ? regra.filter(r => !r.reason && FINAIS.includes(r.status)).sort((a, b) => a.desde - b.desde || a.image_id - b.image_id)
        .filter(r => { const entra = acum < excesso; acum += r.bytes; return entra; }).map(r => ({ ...r, reason: "orcamento" })) : [];
      return [...regra.filter(r => r.reason), ...orc].slice(0, lim).map(({ desde, ...r }) => r);
    },
    async apagarArquivos(caminhos) { log("apagarArquivos", { n: caminhos.length }); db.storage_apagados = [...(db.storage_apagados || []), ...caminhos]; return caminhos; },
    async marcarApagadas(caminhos) {
      let n = 0; for (const i of db.submission_images) { const s = db.submissions.find(x => x.id === i.submission_id);
        if (caminhos.includes(i.storage_path) && !i.purged_at && FINAIS.includes(s?.status)) { i.purged_at = agora().toISOString(); n++; } }
      return n;
    },
  };
}
