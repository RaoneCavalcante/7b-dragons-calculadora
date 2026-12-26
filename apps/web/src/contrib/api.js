// Adaptador do cliente de contribuições: a interface (src/ui/19-contribuir.js) só fala com este objeto.
//  - MOCK (padrão quando config.js não tem URL/chave do Supabase): tudo no localStorage deste navegador, login local,
//    mesmas regras do backend (fluxo.js: TRANSICOES/QUEM_PODE/LIMITES_ENVIO; ETA = estimarETA) e uma "execução do
//    pipeline" simulada para demonstrar a moderação.
//  - SUPABASE (quando configurado): supabase-js empacotado pelo build em assets/supabase.js (carregado só quando preciso,
//    nunca por CDN), seguindo services/supabase/README.md (nomes em inglês; ver CONTRATO).
//
// Formato normalizado de uma contribuição (o mesmo nos dois modos, com os nomes das colunas do backend):
//   { id, created_at, status, kind, game_name_guess, notes, queue_position, eta, rejection_reason, rejection_note,
//     status_note, analyzed_at, published_at, published_item_id, published_item_name, result_pack_version, pr_url,
//     author, image_count, images: [{ url, sha256, bytes, width, height }],
//     extracted: { nome, tipo, subtipo, ef, set, acao, diferencas } | null }
// Fluxo (fluxo.js): o moderador APROVA (→ aprovado); "publicado" só pelo pós-deploy do pipeline (dados no ar).
// Erros: lança ErroContrib com .codigo ∈ sessao | duplicado | limite_diario | limite_imagens | rede | invalido | permissao | nao_encontrado | outro.
import { estimarETA, podeTransitar, FINAIS, ABERTOS, TIPOS_ENVIO, LIMITES_ENVIO } from "../../../../packages/contrib/src/fluxo.js";

export { TIPOS_ENVIO };
export class ErroContrib extends Error { constructor(codigo, msg, extra) { super(msg || codigo); this.codigo = codigo; Object.assign(this, extra || {}); } }

const cfg = () => (globalThis.CALC9D_CONFIG || {}).contrib || {};
const valido = v => typeof v === "string" && v && !v.startsWith("__");
export const configurado = () => valido(cfg().supabaseUrl) && valido(cfg().supabaseAnonKey);
const uuid = () => globalThis.crypto?.randomUUID ? crypto.randomUUID() : "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const proxMinor = v => { const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v || ""); return m ? `${m[1]}.${+m[2] + 1}.0` : null; };
const ACAO = { aprovar: "aprovado", pedir: "em_analise", recusar: "recusado" };
const H24 = 24 * 3600e3;
// Lê o primeiro registro do payload que o pipeline grava (calc9d-extracao v1: itens, sets, acoes) como "campos lidos"
// para a moderação. Tudo aqui é dado (vem de print de terceiros lido por agente): a interface sempre escapa.
export function extrair(payload) {
  if (!payload || typeof payload !== "object") return null;
  const it = payload.itens?.[0] || payload.ornamentos?.[0] || payload.epithets?.[0]; if (!it) return null;
  const set = it.set && payload.sets ? (Array.isArray(payload.sets) ? payload.sets.find(s => s.id === it.set) : payload.sets[it.set]) : null;
  const efSet = set?.linhas ? Object.assign({}, ...set.linhas) : null;
  const ac = Array.isArray(payload.acoes) ? payload.acoes.find(a => a && (a.proposta_id || a.item_id) === it.id) || payload.acoes[0] : null;
  const ef = {}; for (const [k, v] of Object.entries(it.ef || it.ef_arma || {})) if (typeof v === "number" && isFinite(v)) ef[k] = v;   // só números
  return { nome: it.nome || null, tipo: it.tipo || (it.alvo ? "ornament" : "epithet"), subtipo: it.subtipo || null, ef, set: efSet ? { nome: set.nome, ef: efSet } : null,
    acao: typeof ac?.acao === "string" ? ac.acao : null, diferencas: Array.isArray(ac?.diferencas) ? ac.diferencas.slice(0, 20) : [] };
}

// ---------------------------------------------------------------- MOCK ----------------------------------------------------------------
const CHAVE = "calc9d_contrib_mock", CHAVE_PAPEL = "calc9d_contrib_mock_papel", MAX_MOCK = 40;
function criarMock() {
  const ler = () => { try { return JSON.parse(localStorage.getItem(CHAVE) || "null") || { sessao: null, subs: [] }; } catch { return { sessao: null, subs: [] }; } };
  const gravar = d => { d.subs = d.subs.slice(0, MAX_MOCK);
    for (;;) { try { localStorage.setItem(CHAVE, JSON.stringify(d)); return; } catch { if (d.subs.length <= 1) throw new ErroContrib("outro", "armazenamento local cheio"); d.subs.pop(); } } };
  const papel = () => { try { const p = localStorage.getItem(CHAVE_PAPEL); return p === "moderator" || p === "admin" ? p : "user"; } catch { return "user"; } };
  const espera = (ms = 120) => new Promise(r => setTimeout(r, ms));
  const exigir = d => { if (!d.sessao) throw new ErroContrib("sessao"); return d.sessao; };
  const staff = () => { if (papel() === "user") throw new ErroContrib("permissao"); };
  // recompute_queue(): posições de "recebido" por ordem de chegada + ETA de todos os abertos
  const recalcular = (d, agora = new Date()) => {
    const fila = d.subs.filter(s => s.status === "recebido").sort((a, b) => a.created_at.localeCompare(b.created_at));
    for (const s of d.subs) {
      if (FINAIS.includes(s.status)) { s.queue_position = null; s.eta = null; continue; }
      s.queue_position = s.status === "recebido" ? fila.indexOf(s) + 1 : null;
      s.eta = estimarETA({ estado: s.status, agora, posicao: s.queue_position || 1, analisadoEm: s.analyzed_at }).toISOString();
    }
  };
  const norm = s => ({ rejection_reason: null, rejection_note: null, status_note: null, analyzed_at: null, published_at: null, published_item_id: null, published_item_name: null, result_pack_version: null, pr_url: null, extracted: null, ...s,
    image_count: (s.images || []).length, images: (s.images || []).map(i => ({ url: i.mini, sha256: i.sha256, bytes: i.bytes, width: i.width, height: i.height })) });
  return {
    modo: "mock",
    async sessao() { const d = ler(); return d.sessao ? { ...d.sessao, papel: papel() } : null; },
    async entrar(provedor) {
      if (!["discord", "google"].includes(provedor)) throw new ErroContrib("invalido");
      const d = ler(); d.sessao = { user: { id: "demo-" + provedor, nome: "Demo", provedor } }; gravar(d); await espera(80);
      return { ...d.sessao, papel: papel() };
    },
    async sair() { const d = ler(); d.sessao = null; gravar(d); },
    /** sha256 → { submission_id, created_at } das imagens que este usuário já enviou (fora recusadas/canceladas). */
    async jaEnviadas(hashes) {
      const d = ler(), s = d.sessao, out = {}, set = new Set(hashes); if (!s) return out;
      for (const x of d.subs) if (x.user_id === s.user.id && !["recusado", "cancelado"].includes(x.status)) for (const i of x.images || []) if (set.has(i.sha256) && !out[i.sha256]) out[i.sha256] = { submission_id: x.id, created_at: x.created_at };
      return out;
    },
    async enviar({ kind, game_name_guess = "", notes = "", lang = "en", imagens = [] }, progresso) {
      const d = ler(), s = exigir(d);
      if (!TIPOS_ENVIO.includes(kind) || !imagens.length) throw new ErroContrib("invalido");
      if (imagens.some(i => !LIMITES_ENVIO.tipos.includes(i.blob?.type) || i.bytes > LIMITES_ENVIO.bytesImagem)) throw new ErroContrib("invalido");
      const agora = new Date();
      if (d.subs.filter(x => x.user_id === s.user.id && agora - new Date(x.created_at) < H24).length >= LIMITES_ENVIO.enviosPor24h) throw new ErroContrib("limite_diario");
      const ja = await this.jaEnviadas(imagens.map(i => i.sha256));
      const novas = imagens.filter((i, k) => !ja[i.sha256] && imagens.findIndex(x => x.sha256 === i.sha256) === k);
      if (!novas.length) throw new ErroContrib("duplicado");
      if (novas.length > LIMITES_ENVIO.imagensPorEnvio) throw new ErroContrib("limite_imagens");
      for (let i = 0; i < novas.length; i++) { progresso?.(i + 1, novas.length); await espera(60); }
      const x = { id: uuid(), user_id: s.user.id, author: s.user.nome, created_at: agora.toISOString(), status: "recebido", kind,
        game_name_guess: String(game_name_guess).slice(0, 120) || null, notes: String(notes).slice(0, 2000) || null, lang,
        images: novas.map(i => ({ sha256: i.sha256, bytes: i.bytes, width: i.w, height: i.h, mime_type: i.blob.type, mini: i.mini })) };
      d.subs.unshift(x); recalcular(d, agora); gravar(d);
      return { contribuicao: norm(x), ignoradas: imagens.length - novas.length };
    },
    async minhas() { const d = ler(), s = exigir(d); await espera(); return d.subs.filter(x => x.user_id === s.user.id).map(norm); },
    async cancelar(id) {   // cancel_submission(): recebido → cancelado, só a própria
      const d = ler(), s = exigir(d), x = d.subs.find(y => y.id === id && y.user_id === s.user.id);
      if (!x) throw new ErroContrib("nao_encontrado");
      const ok = podeTransitar(x.status, "cancelado", { ator: "usuario" }); if (!ok.ok) throw new ErroContrib("permissao", ok.msg);
      x.status = "cancelado"; recalcular(d); gravar(d); return x.status;
    },
    async fila() {   // moderation_queue(): abertos, aguardando revisão primeiro
      const d = ler(); exigir(d); staff(); await espera();
      return d.subs.filter(x => ABERTOS.includes(x.status))
        .sort((a, b) => (b.status === "aguardando_revisao") - (a.status === "aguardando_revisao") || (b.status === "aprovado") - (a.status === "aprovado") || a.created_at.localeCompare(b.created_at)).map(norm);
    },
    async moderar(id, acao, { motivo = null, nota = "" } = {}) {   // moderate_submission()
      const d = ler(); exigir(d); staff();
      const x = d.subs.find(y => y.id === id); if (!x) throw new ErroContrib("nao_encontrado");
      const para = ACAO[acao], ok = podeTransitar(x.status, para, { motivo, ator: "moderador" }); if (!ok.ok) throw new ErroContrib("permissao", ok.msg);
      const agora = new Date(), txt = String(nota || "").trim().slice(0, 1000) || null; x.status = para;
      // moderate_submission(): nota vira rejection_note na recusa e status_note nas outras transições
      if (para === "recusado") { x.rejection_reason = motivo; x.rejection_note = txt; x.status_note = null; } else x.status_note = txt;
      recalcular(d, agora); gravar(d); return x.status;
    },
    /** Só no modo demonstração: faz o papel do pipeline — análise (recebido/em_analise → aguardando_revisao) e
     *  pós-deploy (aprovado → publicado, com o item publicado). */
    async simularExecucao() {
      const d = ler(), agora = new Date(); let n = 0;
      for (const x of d.subs) if (x.status === "aprovado") {
        x.status = "publicado"; x.published_at = agora.toISOString(); x.result_pack_version = proxMinor(globalThis.CALC9D_DADOS?.versao);
        x.published_item_id = null; x.published_item_name = x.extracted?.nome || x.game_name_guess || null; x.status_note = null; n++;
      } else if (x.status === "recebido" || x.status === "em_analise") {
        x.status = "aguardando_revisao"; x.analyzed_at = agora.toISOString(); x.status_note = null;
        x.extracted = { nome: x.game_name_guess || null, tipo: x.kind, ef: {}, acao: "novo", diferencas: [], demo: true }; n++;
      }
      recalcular(d, agora); gravar(d); return n;
    },
  };
}

// -------------------------------------------------------------- SUPABASE --------------------------------------------------------------
// Contrato: services/supabase/README.md §3. Se o backend mudar nomes, só este bloco muda.
export const CONTRATO = {
  bucket: "submissions",                          // privado; caminho <uid>/<submission_id>/<n>.<ext>; sem upsert
  tabela: "submissions", imagens: "submission_images", perfis: "profiles",
  rpc: { minhas: "my_submissions", status: "submission_status", cancelar: "cancel_submission", fila: "moderation_queue", moderar: "moderate_submission", stats: "public_stats" },
  urlAssinadaSeg: 3600,
};
function carregarScript(src) {
  return new Promise((ok, falha) => { const s = document.createElement("script"); s.src = src; s.async = true; s.onload = ok; s.onerror = () => falha(new ErroContrib("rede")); document.head.appendChild(s); });
}
// Erros do README §3: 42501 permissão · P0001 hint rate_limit · P0001 "no máximo N imagens" · 23514 inválido · 23505 duplicado · P0002 não encontrado
export function traduzErro(e) {
  if (e instanceof ErroContrib) return e;
  const m = String(e?.message || e || ""), c = e?.code || "", h = e?.hint || "";
  if (c === "P0001" && h === "rate_limit") return new ErroContrib("limite_diario", m);
  if (c === "P0001" && /no máximo \d+ imagens|max.*images/i.test(m)) return new ErroContrib("limite_imagens", m);
  if (c === "23505") return new ErroContrib("duplicado", m);
  if (c === "23514") return new ErroContrib("invalido", m);
  if (c === "P0002") return new ErroContrib("nao_encontrado", m);
  if (c === "42501" || /permission denied|row-level security/i.test(m)) return new ErroContrib("permissao", m);
  if (/JWT|session|not authenticated/i.test(m)) return new ErroContrib("sessao", m);
  if (/Failed to fetch|NetworkError|Load failed|fetch/i.test(m)) return new ErroContrib("rede", m);
  return new ErroContrib("outro", m);
}
function criarSupabase() {
  let cliente = null;
  const sb = async () => {
    if (cliente) return cliente;
    if (!globalThis.Calc9dSupabase) { const b = (globalThis.CALC9D_CONFIG || {}).build; await carregarScript("assets/supabase.js" + (b ? "?v=" + b : "")); }
    cliente = globalThis.Calc9dSupabase.createClient(cfg().supabaseUrl, cfg().supabaseAnonKey, { auth: { persistSession: true, detectSessionInUrl: true, flowType: "pkce" } });
    return cliente;
  };
  const chk = r => { if (r.error) throw traduzErro(r.error); return r.data; };
  const usuario = async () => { const { data } = await (await sb()).auth.getSession(); if (!data?.session) throw new ErroContrib("sessao"); return data.session.user; };
  // Imagens (URLs assinadas; as apagadas pela retenção ficam sem URL). my_submissions() e moderation_queue() já trazem
  // status_note, published_* e (na fila) o payload lido pelo pipeline.
  const completar = async rows => {
    const c = await sb(), ids = rows.map(r => r.id); if (!ids.length) return [];
    const imgs = chk(await c.from(CONTRATO.imagens).select("submission_id, storage_path, sha256, bytes, width, height, purged_at").in("submission_id", ids).order("id"));
    const urls = {}, caminhos = imgs.filter(i => !i.purged_at).map(i => i.storage_path);
    if (caminhos.length) { const { data } = await c.storage.from(CONTRATO.bucket).createSignedUrls(caminhos, CONTRATO.urlAssinadaSeg); (data || []).forEach(x => { if (x.signedUrl) urls[x.path] = x.signedUrl; }); }
    return rows.map(({ payload, display_name, ...r }) => ({ notes: null, status_note: null, published_at: null, published_item_id: null, published_item_name: null, analyzed_at: null, ...r,
      author: display_name || null, extracted: extrair(payload),
      images: imgs.filter(i => i.submission_id === r.id).map(i => ({ url: urls[i.storage_path] || "", sha256: i.sha256, bytes: i.bytes, width: i.width, height: i.height })) }));
  };
  return {
    modo: "supabase",
    async sessao() {
      try { const c = await sb(); const { data } = await c.auth.getSession(); const u = data?.session?.user; if (!u) return null;
        const p = chk(await c.from(CONTRATO.perfis).select("display_name, role").eq("id", u.id).maybeSingle());   // papel vem de profiles.role
        return { user: { id: u.id, nome: p?.display_name || "?", provedor: u.app_metadata?.provider || "" }, papel: p?.role || "user" };
      } catch (e) { throw traduzErro(e); }
    },
    async entrar(provedor) {
      chk(await (await sb()).auth.signInWithOAuth({ provider: provedor, options: { redirectTo: location.origin + location.pathname + "?contrib=1" } }));
      return { redirecionando: true };
    },
    async sair() { await (await sb()).auth.signOut(); },
    async jaEnviadas(hashes) {
      if (!hashes.length) return {};
      try { const u = await usuario(), c = await sb();
        const rows = chk(await c.from(CONTRATO.imagens).select(`sha256, submission_id, ${CONTRATO.tabela}!inner(created_at, status, user_id)`).in("sha256", hashes).eq(`${CONTRATO.tabela}.user_id`, u.id));
        const out = {}; for (const r of rows || []) { const s = r[CONTRATO.tabela]; if (s && !["recusado", "cancelado"].includes(s.status) && !out[r.sha256]) out[r.sha256] = { submission_id: r.submission_id, created_at: s.created_at }; }
        return out;
      } catch { return {}; }
    },
    async enviar({ kind, game_name_guess = "", notes = "", lang = "en", imagens = [] }, progresso) {
      const c = await sb(); let id = null;
      try {
        const u = await usuario();
        const ja = await this.jaEnviadas(imagens.map(i => i.sha256));
        const novas = imagens.filter((i, k) => !ja[i.sha256] && imagens.findIndex(x => x.sha256 === i.sha256) === k);
        if (!novas.length) throw new ErroContrib("duplicado");
        if (novas.length > LIMITES_ENVIO.imagensPorEnvio) throw new ErroContrib("limite_imagens");
        // não envia user_id nem status: o banco preenche (recebido, posição, ETA)
        const row = chk(await c.from(CONTRATO.tabela).insert({ kind, game_name_guess: String(game_name_guess).slice(0, 120) || null, notes: String(notes).slice(0, 2000) || null, lang }).select().single());
        id = row.id;
        const meta = [];
        for (let i = 0; i < novas.length; i++) {
          progresso?.(i + 1, novas.length);
          const x = novas[i], ext = { "image/webp": "webp", "image/png": "png", "image/jpeg": "jpg" }[x.blob.type] || "jpg", caminho = `${u.id}/${id}/${i + 1}.${ext}`;
          chk(await c.storage.from(CONTRATO.bucket).upload(caminho, x.blob, { contentType: x.blob.type, upsert: false }));
          meta.push({ submission_id: id, storage_path: caminho, mime_type: x.blob.type, width: x.w, height: x.h, bytes: x.bytes, sha256: x.sha256 });
        }
        chk(await c.from(CONTRATO.imagens).insert(meta));
        return { contribuicao: (await completar([row]))[0], ignoradas: imagens.length - novas.length };
      } catch (e) {
        // envio pela metade: cancela (o README pede cancel_submission em vez de DELETE)
        if (id) { try { await c.rpc(CONTRATO.rpc.cancelar, { p_id: id }); } catch { /* o pipeline limpa */ } }
        throw traduzErro(e);
      }
    },
    async minhas() { try { await usuario(); return completar(chk(await (await sb()).rpc(CONTRATO.rpc.minhas)) || []); } catch (e) { throw traduzErro(e); } },
    async cancelar(id) { try { return chk(await (await sb()).rpc(CONTRATO.rpc.cancelar, { p_id: id })); } catch (e) { throw traduzErro(e); } },
    async fila() { try { await usuario(); return completar(chk(await (await sb()).rpc(CONTRATO.rpc.fila)) || []); } catch (e) { throw traduzErro(e); } },
    async moderar(id, acao, { motivo = null, nota = "" } = {}) {
      try { return chk(await (await sb()).rpc(CONTRATO.rpc.moderar, { p_id: id, p_status: ACAO[acao], p_reason: acao === "recusar" ? motivo : null, p_note: nota || null })); }
      catch (e) { throw traduzErro(e); }
    },
  };
}

let api = null;
/** Adaptador ativo (criado na primeira chamada). */
export function obterApi() { return (api ||= configurado() ? criarSupabase() : criarMock()); }
/** Só para testes: força um modo. */
export function _usarModo(m) { api = m === "supabase" ? criarSupabase() : criarMock(); return api; }
