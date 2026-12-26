// ---------- Enviar itens (contribuições da comunidade): login → prints → recibo com previsão → Meus envios → fila do moderador ----------
// Fala só com o adaptador Calc9dContrib.api() (mock no localStorage sem Supabase configurado; Supabase quando configurado).
const CTB = globalThis.Calc9dContrib;
let ctb = { aba:"enviar", tipo:"item", imgs:[], nome:"", notas:"", aviso:"", proc:0, enviando:null, recibo:null, sessao:undefined, lista:null, fila:null, erro:"", carregando:false, mod:{}, confCancel:null };
const ctApi = () => CTB.api();
const ctMax = () => CTB.LIMITES.imagensEnvio;
const ctOnline = () => navigator.onLine !== false;
const ctLoc = () => I18n.info().html;
function ctData(iso, hora = true) { if (!iso) return ""; const d = new Date(iso); if (isNaN(d)) return "";
  return d.toLocaleString(ctLoc(), hora ? { weekday:"short", day:"numeric", month:"short", hour:"2-digit", minute:"2-digit" } : { day:"numeric", month:"short", year:"numeric" }); }
// Para os roteiros de QA (o estado fica no bloco da interface, fora do escopo global).
function ctQa() { return { ctb, busca }; }
const ctTipo = k => t("ct.t." + (CTB.TIPOS_ENVIO.includes(k) ? k : "item"));
const ctErro = e => t("ct.e." + (["duplicado", "limite_diario", "limite_imagens", "sessao", "rede", "invalido", "permissao", "nao_encontrado"].includes(e?.codigo) ? e.codigo : (ctOnline() ? "outro" : "rede")),
  { n:e?.codigo === "limite_diario" ? CTB.LIMITES.enviosPor24h : CTB.LIMITES.imagensEnvio });
const ctEhMod = () => !!ctb.sessao && ctb.sessao.papel !== "user";
const ctToque = () => matchMedia("(pointer:coarse)").matches;
const ctImgsValidas = () => ctb.imgs.filter(x => !x.dup);

function modalContrib(aba, opts = {}) {
  if (aba) ctb.aba = aba;
  if (ctb.aba === "fila" && ctb.sessao && !ctEhMod()) ctb.aba = "enviar";
  if (opts.recomecar) ctb.recibo = null;
  const m = abrir(`${cab(t("ct.titulo"))}<div class="cttop"><div class="ctabs" id="cttabs" role="tablist"></div>${CTB.configurado() ? "" : `<span class="ctdemo">${t("ct.demo")}</span>`}</div><div id="ctbody" aria-live="polite"></div>`, "ctb" + (ctb.aba === "fila" ? " wide" : ""));
  m.dataset.m = "contrib";
  m.onclick = ctClique; m.oninput = ctInput; m.onchange = ctChange;
  m.ondragover = e => { const d = e.target.closest?.("#ctdrop"); if (d) { e.preventDefault(); d.classList.add("on"); } };
  m.ondragleave = e => { const d = e.target.closest?.("#ctdrop"); if (d) d.classList.remove("on"); };
  m.ondrop = e => { const d = e.target.closest?.("#ctdrop"); if (!d) return; e.preventDefault(); d.classList.remove("on"); ctbAdicionar(e.dataTransfer.files); };
  m.onkeydown = e => { if ((e.key === "Enter" || e.key === " ") && e.target.id === "ctdrop") { e.preventDefault(); $("#ctfile")?.click(); } };
  drawCtb();
  if (opts.arquivos?.length) ctbAdicionar(opts.arquivos);
  if (ctb.sessao === undefined) ctApi().sessao().then(s => { ctb.sessao = s; ctAoEntrar(); }).catch(() => { ctb.sessao = null; drawCtb(); });
  else ctAoEntrar();
}
function ctAoEntrar() { if (ctb.aba === "minhas" && ctb.sessao) ctCarregar("minhas"); else if (ctb.aba === "fila" && ctEhMod()) ctCarregar("fila"); else drawCtb(); }
const ctAberto = () => !$("#veu").hidden && $("#modal").dataset.m === "contrib";

function drawCtb() {
  if (!ctAberto()) return;
  const m = $("#modal");
  m.className = "ctb" + (ctb.aba === "fila" ? " wide" : "");
  const abas = [["enviar", t("ct.abaEnviar")], ["minhas", t("ct.abaMinhas")], ...(ctEhMod() ? [["fila", t("ct.abaFila")]] : [])];
  $("#cttabs").innerHTML = abas.map(([k, n]) => `<button role="tab" data-ctaba="${k}" aria-selected="${ctb.aba === k}" class="${ctb.aba === k ? "on" : ""}">${esc(n)}</button>`).join("");
  $("#ctbody").innerHTML = ctb.sessao === undefined ? `<p class="hint ctcarr">${t("ct.carregando")}</p>` : !ctb.sessao ? ctLoginHTML() : ctb.aba === "minhas" ? ctMinhasHTML() : ctb.aba === "fila" ? ctFilaHTML() : ctb.recibo ? ctReciboHTML() : ctEnviarHTML();
}
function ctFoco(sel) { setTimeout(() => $(sel)?.focus(), 0); }

// ----- login -----
function ctLoginHTML() {
  return `<div class="ctcard ctlogin"><b>${t("ct.loginTit")}</b><p class="hint">${t("ct.loginTxt")}</p>
    <div class="ctprov"><button class="cap ctdisc" data-ctentrar="discord"><span class="pv" aria-hidden="true">D</span>${esc(t("ct.entrarCom", { p:"Discord" }))}</button>${ctProvedores().includes("google") ? `<button class="cap ghost" data-ctentrar="google"><span class="pv" aria-hidden="true">G</span>${esc(t("ct.entrarCom", { p:"Google" }))}</button>` : ""}</div>
    ${ctb.aviso ? `<p class="erro" role="alert">${esc(ctb.aviso)}</p>` : ""}</div>`;
}
function ctUsuarioHTML() {
  const s = ctb.sessao, nome = s.user?.nome || "?", prov = { discord:"Discord", google:"Google" }[s.user?.provedor] || s.user?.provedor || "";
  return `<div class="ctuser"><span class="ctav" aria-hidden="true">${esc(nome.slice(0, 1).toUpperCase())}</span><div><b>${esc(nome)}${ctEhMod() ? ` <span class="ctrole">${t("ct.moderador")}</span>` : ""}</b><small>${esc(prov ? t("ct.via", { p:prov }) : "")}</small></div><button class="cap ghost sm" data-ct="sair">${t("ct.sair")}</button></div>`;
}

// ----- enviar -----
function ctEnviarHTML() {
  const n = ctb.imgs.length, val = ctImgsValidas().length, max = ctMax(), off = !ctOnline();
  const env = ctb.enviando;
  const thumbs = ctb.imgs.map((x, i) => `<div class="ctimg ${x.dup ? "dup" : ""}"><img src="${esc(x.url)}" alt="${esc(t("ct.verImg", { n:i + 1 }))}"><button class="x sm" data-ctrm="${x.id}" aria-label="${esc(t("ct.remover", { n:i + 1 }))}" ${env ? "disabled" : ""}>×</button>${x.dup ? `<span class="ctdup">${esc(x.dup === "local" ? t("ct.dupLocal") : t("ct.dupEnviada", { data:ctData(x.dupData, false) }))}</span>` : `<span class="ctkb">${kb(x.bytes)}</span>`}</div>`).join("");
  return `${ctUsuarioHTML()}
    ${off ? `<p class="ctoff" role="status">${t("ct.offline")}</p>` : ""}
    <h4>${t("ct.oque")}</h4>
    <div class="cttipos" role="radiogroup" aria-label="${esc(t("ct.oque"))}">${CTB.TIPOS_ENVIO.map(k => `<button role="radio" aria-checked="${ctb.tipo === k}" class="${ctb.tipo === k ? "on" : ""}" data-cttipo="${k}">${esc(ctTipo(k))}</button>`).join("")}</div>
    <h4>${t("ct.prints")} <small class="ctcnt">${t("ct.contagem", { n, max })}</small></h4>
    <label class="drop ctdrop ${n >= max ? "cheio" : ""}" id="ctdrop" tabindex="0" role="button" aria-describedby="ctlim"><b>${t(ctToque() ? "ct.dropToque" : "ct.drop")}</b><small id="ctlim">${t("ct.dropLim", { max })}</small><input type="file" accept="image/png,image/jpeg,image/webp,image/*" multiple id="ctfile" hidden></label>
    ${ctToque() ? `<div class="ctcam"><label class="cap ghost" for="ctcam">${t("ct.camera")}</label><input type="file" accept="image/*" capture="environment" id="ctcam" hidden></div>` : ""}
    ${ctb.proc ? `<p class="hint">${t("ct.preparando")}</p>` : ""}
    ${n ? `<div class="ctimgs">${thumbs}</div>` : ""}
    <div class="ctcampos2"><label class="fld"><span>${t("ct.nome")}</span><input id="ctnome" maxlength="120" autocomplete="off" value="${esc(ctb.nome)}" placeholder="${esc(t("ct.nomePh"))}"></label>
    <label class="fld"><span>${t("ct.notas")}</span><textarea id="ctnotas" rows="3" maxlength="1000" placeholder="${esc(t("ct.notasPh"))}">${esc(ctb.notas)}</textarea></label></div>
    ${ctb.aviso ? `<p class="erro" id="ctav" role="alert">${esc(ctb.aviso)}</p>` : ""}
    <div class="bar"><button class="cap ghost" data-fechar>${t("comum.cancelar")}</button><button class="cap" id="ctenv" ${!val || off || env || ctb.proc ? "disabled" : ""}>${env ? esc(t("ct.enviando", { i:env.i, n:env.n })) : esc(val ? t("ct.enviarN", { n:val }) : t("ct.precisaImg"))}</button></div>`;
}
async function ctbAdicionar(files) {
  const lst = [...(files || [])].filter(f => f && String(f.type || "").startsWith("image/"));
  if (!lst.length) return;
  const max = ctMax(), avisos = []; let fora = 0;
  ctb.recibo = null; ctb.proc++; ctb.aviso = ""; drawCtb();
  try {
    for (const f of lst) {
      if (ctb.imgs.length >= max) { fora++; continue; }
      const nome = f.name || "image";
      let sha; try { sha = await CTB.sha256Hex(f); } catch { avisos.push(t("ct.naoImg", { nome })); continue; }
      const r = await CTB.reduzir(f, { ladoMax:CTB.LIMITES.ladoMax, maxBytes:CTB.LIMITES.bytesImagem });
      if (r.erro) { avisos.push(t(r.erro === "grande" ? "ct.grande" : "ct.naoImg", { nome })); continue; }
      if (ctb.imgs.length >= max) { fora++; continue; }
      const mini = await CTB.miniatura(r.blob, 480);
      ctb.imgs.push({ id:"ci" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), blob:r.blob, url:URL.createObjectURL(r.blob), sha256:sha, w:r.w, h:r.h, bytes:r.blob.size, mini,
        dup:ctb.imgs.some(x => x.sha256 === sha) ? "local" : null });
    }
    await ctChecarEnviadas();
  } finally { ctb.proc = Math.max(0, ctb.proc - 1); }
  if (fora) avisos.unshift(t("ct.cheio", { max, n:fora }));
  ctb.aviso = avisos.join(" ");
  drawCtb();
}
// Marca as imagens que este usuário já enviou antes (o servidor confere de novo no envio).
async function ctChecarEnviadas() {
  if (!ctb.sessao || !ctb.imgs.length) return;
  try { const ja = await ctApi().jaEnviadas(ctb.imgs.map(x => x.sha256)); for (const x of ctb.imgs) if (!x.dup && ja[x.sha256]) { x.dup = "enviada"; x.dupData = ja[x.sha256].created_at; } } catch { /* sem rede */ }
}
function ctLimparImgs() { ctb.imgs.forEach(x => URL.revokeObjectURL(x.url)); ctb.imgs = []; }
async function ctEnviar() {
  if (ctb.enviando || ctb.proc) return;
  if (!ctImgsValidas().length) { ctb.aviso = t("ct.precisaImg"); return drawCtb(); }
  if (!ctOnline()) { ctb.aviso = t("ct.offline"); return drawCtb(); }
  ctb.aviso = ""; ctb.enviando = { i:0, n:ctImgsValidas().length }; drawCtb();
  try {
    const r = await CTB.enviar({ kind:ctb.tipo, game_name_guess:ctb.nome.trim(), notes:ctb.notas.trim(), lang:I18n.lang() === "pt" ? "pt-BR" : I18n.lang(), imagens:ctb.imgs.filter(x => x.dup !== "enviada") }, (i, n) => { ctb.enviando = { i, n }; drawCtb(); });
    const ign = r.ignoradas + ctb.imgs.filter(x => x.dup === "enviada").length;
    ctb.recibo = { c:r.contribuicao, ignoradas:ign }; ctLimparImgs(); ctb.nome = ctb.notas = ""; ctb.lista = null;
  } catch (e) {
    if (e?.codigo === "sessao") ctb.sessao = null;
    ctb.aviso = t("ct.erroEnvio", { m:ctErro(e) });
  } finally { ctb.enviando = null; }
  drawCtb(); if (ctb.recibo) ctFoco("#ctrec");
}
// Provedores de login liberados (config.js). Só aparece o botão do que está ligado no Supabase.
const ctProvedores = () => { const p = (globalThis.CALC9D_CONFIG || {}).contrib?.provedores; return Array.isArray(p) && p.length ? p : ["discord"]; };
// Quando o agente analisa: próxima execução, mais uma volta a cada "capacidade" envios na frente.
function ctAnalise(c) {
  if (!c.queue_position) return null;
  let ex = CTB.proximaExecucao(new Date()); const voltas = Math.max(0, Math.ceil(c.queue_position / CTB.SLA_PADRAO.capacidade) - 1);
  for (let i = 0; i < voltas; i++) ex = CTB.proximaExecucao(ex);
  return ex;
}
function ctReciboHTML() {
  const c = ctb.recibo.c, an = ctAnalise(c);
  return `<div class="ctrec" id="ctrec" tabindex="-1"><span class="ctok" aria-hidden="true">✓</span><h4>${t("ct.recebido")}</h4>
    ${an ? `<p class="cteta">${t("ct.analise", { data:`<b>${esc(ctData(an))}</b>` })}</p>` : ""}
    <p class="cteta">${t("ct.previsto", { data:`<b>${esc(ctData(c.eta))}</b>` })}</p>
    ${c.queue_position ? `<p class="hint">${esc(t("ct.posicao", { n:c.queue_position, r:CTB.SLA_PADRAO.revisaoHoras }))}</p>` : ""}
    ${ctb.recibo.ignoradas ? `<p class="hint">${esc(t("ct.ignoradas", { n:ctb.recibo.ignoradas }))}</p>` : ""}
    <p class="hint">${t("ct.recNota")}</p></div>
    <div class="bar"><button class="cap ghost" data-ct="mais">${t("ct.enviarMais")}</button><button class="cap" data-ctaba="minhas">${t("ct.abaMinhas")}</button></div>`;
}

// ----- Meus envios / fila -----
async function ctCarregar(qual) {
  ctb.carregando = true; ctb.erro = ""; drawCtb();
  try { const r = await (qual === "fila" ? ctApi().fila() : ctApi().minhas()); ctb[qual === "fila" ? "fila" : "lista"] = r; }
  catch (e) { if (e?.codigo === "sessao") ctb.sessao = null; ctb.erro = t("ct.erroCarregar", { m:ctErro(e) }); }
  ctb.carregando = false; drawCtb();
}
// "Abrir na calculadora": o pós-deploy grava published_item_id (id no catálogo) e published_item_name.
const ctNomePublicado = c => (c.published_item_id && cat.item?.(c.published_item_id)?.nome) || c.published_item_name || c.extracted?.nome || c.game_name_guess || "";
// Recusas em que reenviar resolve (print ruim / dado duvidoso): botão "Enviar de novo" com tipo e nome preenchidos.
// Não há estado "aguardando informação": o print recusado é imutável e o reenvio cria um envio novo (ver ENTREGA.md).
const CT_REENVIO = ["ilegivel", "dados_conflitantes", "outro"], FINAIS_CT = ["publicado", "recusado", "cancelado"];
const ctChip = st => `<span class="ctst st-${esc(st)}">${esc(t("ct.st." + st))}</span>`;
function ctMinhasHTML() {
  const L = ctb.lista;
  if (ctb.carregando && !L) return `${ctUsuarioHTML()}<p class="hint ctcarr">${t("ct.carregando")}</p>`;
  if (ctb.erro && !L) return `${ctUsuarioHTML()}<div class="ctcard ctvazio"><p class="erro" role="alert">${esc(ctb.erro)}</p><button class="cap ghost" data-ct="recarregar">${t("ct.tentar")}</button></div>`;
  if (!L || !L.length) return `${ctUsuarioHTML()}<div class="ctcard ctvazio"><p class="hint">${t("ct.vazio")}</p><button class="cap" data-ctaba="enviar">${t("ct.titulo")}</button></div>`;
  const linha = c => {
    const nome = c.game_name_guess || ctTipo(c.kind), im = c.images || [], st = c.status;
    const det = st === "recusado" ? `<small class="ctmot">${esc(t("ct.motivo", { m:t("ct.m." + (CTB.MOTIVOS_RECUSA.includes(c.rejection_reason) ? c.rejection_reason : "outro")) }))}</small>`
      : st === "publicado" ? `<small>${esc(t("ct.publicadoEm", { data:ctData(c.published_at || c.updated_at, false), v:c.result_pack_version || "—" }))}</small>`
      : st === "aprovado" ? `<small class="cteta2">${esc(t("ct.aprovadoInfo"))}</small>`
      : c.eta ? `<small class="cteta2">${esc(t("ct.prevMin", { data:ctData(c.eta) }))}</small>` : "";
    const nota = c.rejection_note ? `<small class="ctnota">${esc(t("ct.notaMod", { m:c.rejection_note }))}</small>`
      : c.status_note && !FINAIS_CT.includes(st) ? `<small class="ctnota">${esc(t("ct.notaStatus", { m:c.status_note }))}</small>` : "";
    const conf = ctb.confCancel === c.id, nomePub = ctNomePublicado(c);
    const acao = st === "recebido" ? `<button class="cap ghost ${conf ? "warn" : ""}" data-ctcancel="${esc(c.id)}" aria-label="${esc(conf ? t("ct.cancelarConf") : t("ct.cancelarAria", { nome }))}">${t(conf ? "ct.cancelarConf" : "ct.cancelar")}</button>`
      : st === "publicado" && nomePub ? `<button class="cap ghost" data-ctabrir="${esc(nomePub)}">${t("ct.abrirItem")}</button>`
      : st === "recusado" && CT_REENVIO.includes(c.rejection_reason) ? `<button class="cap ghost" data-ctreenviar="${esc(c.id)}">${t("ct.reenviar")}</button>` : "";
    return `<div class="ctrow st-${esc(st)}"><span class="ctmini">${im[0]?.url ? `<img src="${esc(im[0].url)}" alt="">` : ""}</span>
      <div class="ctinf"><div class="ctl1"><b>${esc(nome)}</b>${ctChip(st)}</div><small>${esc(t("ct.resumo", { tipo:ctTipo(c.kind), n:c.image_count ?? im.length, data:ctData(c.created_at, false) }))}</small>${det}${nota}</div>
      ${acao ? `<div class="ctact">${acao}</div>` : ""}</div>`;
  };
  return `${ctUsuarioHTML()}${!ctOnline() ? `<p class="ctoff" role="status">${t("ct.offlineLista")}</p>` : ""}${ctb.erro ? `<p class="erro" role="alert">${esc(ctb.erro)}</p>` : ""}<div class="ctlist">${L.map(linha).join("")}</div>`;
}
function ctCamposHTML(c) {
  const x = c.extracted;
  const efs = ef => Object.entries(ef || {}).map(([k, v]) => `<li><span>${esc(efNome(k))}</span><b>${v > 0 ? "+" : ""}${fmt(v, 2)}</b></li>`).join("");
  const tipo = x && [x.tipo === "arma" ? "Weapon" : (CTB.TIPOS_ENVIO.includes(x.tipo) ? ctTipo(x.tipo) : x.tipo), x.subtipo].filter(Boolean).join(" · ");
  const acaoTxt = x?.acao && ["novo", "conflito", "duplicado", "melhoria_thumb"].includes(x.acao) ? t("ct.acao." + x.acao) : "";
  const difs = (x?.diferencas || []).map(d => `<li>${esc(t("ct.dif", { k:efNome(String(d?.chave ?? "")), a:String(d?.lido ?? "—"), b:String(d?.catalogo ?? "—") }))}</li>`).join("");
  const campos = x ? `<dl class="ctdl">${acaoTxt ? `<dt>${t("ct.campoAcao")}</dt><dd>${esc(acaoTxt)}</dd>` : ""}<dt>${t("ct.campoNome")}</dt><dd>${esc(x.nome || "—")}</dd><dt>${t("ct.campoTipo")}</dt><dd>${esc(tipo || "—")}</dd>
      <dt>${t("ct.campoEfeitos")}</dt><dd>${efs(x.ef) ? `<ul class="ctefs">${efs(x.ef)}</ul>` : "—"}</dd>${x.set?.ef ? `<dt>${t("ct.campoSet")}</dt><dd><ul class="ctefs">${efs(x.set.ef)}</ul></dd>` : ""}${difs ? `<dt>${t("ct.campoDif")}</dt><dd><ul class="ctefs ctdifs">${difs}</ul></dd>` : ""}</dl>`
    : `<p class="hint">${t("ct.semLeitura")}</p>`;
  const pr = c.pr_url && /^https:\/\/github\.com\//.test(c.pr_url) ? `<p class="ctnotas"><a class="lnk" href="${esc(c.pr_url)}" target="_blank" rel="noopener">Pull request ↗</a></p>` : "";
  const sn = c.status_note ? `<p class="ctnotas">${esc(t("ct.notaStatus", { m:c.status_note }))}</p>` : "";
  const apr = c.status === "aprovado" ? `<p class="hint">${esc(t("ct.aprovadoFila"))}</p>` : "";
  return `${apr}${campos}${c.notes ? `<p class="ctnotas"><small>${t("ct.campoNotas")}</small>${esc(c.notes)}</p>` : ""}${sn}${pr}`;
}
function ctFilaHTML() {
  const L = ctb.fila, demo = !CTB.configurado() ? `<div class="ctdemobar"><button class="cap ghost" data-ct="simular">${t("ct.simular")}</button></div>` : "";
  if (ctb.carregando && !L) return `${ctUsuarioHTML()}<p class="hint ctcarr">${t("ct.carregando")}</p>`;
  if (ctb.erro && !L) return `${ctUsuarioHTML()}<div class="ctcard ctvazio"><p class="erro" role="alert">${esc(ctb.erro)}</p><button class="cap ghost" data-ct="recarregar">${t("ct.tentar")}</button></div>`;
  if (!L || !L.length) return `${ctUsuarioHTML()}${demo}<div class="ctcard ctvazio"><p class="hint">${t("ct.filaVazia")}</p></div>`;
  const card = c => {
    const st = ctb.mod[c.id] ||= { img:0, acao:null, motivo:"ilegivel", nota:"" }, im = c.images || [], pode = CTB.QUEM_PODE.moderador[c.status] || [];
    const atual = im[Math.min(st.img, im.length - 1)];
    const form = st.acao ? `<div class="ctmform">${st.acao === "recusar" ? `<label class="fld"><span>${t("ct.motivoSel")}</span><select data-ctmot="${esc(c.id)}">${CTB.MOTIVOS_RECUSA.map(k => `<option value="${k}" ${st.motivo === k ? "selected" : ""}>${esc(t("ct.m." + k))}</option>`).join("")}</select></label>` : ""}
        <label class="fld"><span>${t(st.acao === "pedir" ? "ct.notaPedido" : "ct.notaCampo")}</span><textarea rows="2" maxlength="500" data-ctnota="${esc(c.id)}">${esc(st.nota)}</textarea></label>
        <div class="ctmacts"><button class="cap ghost" data-ctmvolta="${esc(c.id)}">${t("ct.voltar")}</button><button class="cap ${st.acao === "recusar" ? "ctdanger" : ""}" data-ctmconf="${esc(c.id)}">${t(st.acao === "recusar" ? "ct.confirmarRecusa" : "ct.confirmarPedido")}</button></div></div>`
      : `<div class="ctmacts">${pode.includes("em_analise") ? `<button class="cap ghost" data-ctm="pedir" data-id="${esc(c.id)}">${t("ct.pedir")}</button>` : ""}${pode.includes("recusado") ? `<button class="cap ghost" data-ctm="recusar" data-id="${esc(c.id)}">${t("ct.recusar")}</button>` : ""}${pode.includes("aprovado") ? `<button class="cap" data-ctm="aprovar" data-id="${esc(c.id)}">${t("ct.aprovar")}</button>` : ""}</div>`;
    return `<article class="ctmod" data-ctcard="${esc(c.id)}"><div class="ctshot"><div class="ctframe">${atual?.url ? `<img src="${esc(atual.url)}" alt="${esc(t("ct.verImg", { n:st.img + 1 }))}">` : ""}</div>
        ${im.length > 1 ? `<div class="ctths">${im.map((x, i) => `<button class="${i === st.img ? "on" : ""}" data-ctth="${esc(c.id)}" data-i="${i}" aria-label="${esc(t("ct.verImg", { n:i + 1 }))}" aria-pressed="${i === st.img}"><img src="${esc(x.url)}" alt=""></button>`).join("")}</div>` : ""}</div>
      <div class="ctcampos"><div class="ctl1"><b>${esc(c.game_name_guess || c.extracted?.nome || ctTipo(c.kind))}</b>${ctChip(c.status)}</div><small>${esc(t("ct.porQuem", { u:c.author || "—", data:ctData(c.created_at) }))}</small>
        <h5>${t("ct.extraido")}</h5>${ctCamposHTML(c)}${form}</div></article>`;
  };
  return `${ctUsuarioHTML()}${demo}${ctb.erro ? `<p class="erro" role="alert">${esc(ctb.erro)}</p>` : ""}<div class="ctfila">${L.map(card).join("")}</div>`;
}
async function ctModerar(id, acao) {
  const st = ctb.mod[id] || {};
  try {
    await ctApi().moderar(id, acao, { motivo:acao === "recusar" ? st.motivo : null, nota:st.nota || "" });
    delete ctb.mod[id]; ctb.lista = null; await ctCarregar("fila");
    toast(t({ aprovar:"ct.aprovado", pedir:"ct.devolvido", recusar:"ct.recusadoOk" }[acao]));
  } catch (e) { ctb.erro = t("ct.erroEnvio", { m:ctErro(e) }); }
  drawCtb();
}

// ----- eventos -----
function ctInput(e) {
  const tg = e.target;
  if (tg.id === "ctnome") ctb.nome = tg.value;
  else if (tg.id === "ctnotas") ctb.notas = tg.value;
  else if (tg.dataset.ctnota) (ctb.mod[tg.dataset.ctnota] ||= {}).nota = tg.value;
}
function ctChange(e) {
  const tg = e.target;
  if ((tg.id === "ctfile" || tg.id === "ctcam") && tg.files.length) { const f = [...tg.files]; tg.value = ""; ctbAdicionar(f); }
  if (tg.dataset.ctmot) (ctb.mod[tg.dataset.ctmot] ||= {}).motivo = tg.value;
}
async function ctClique(e) {
  const tg = e.target;
  if (tg.closest("[data-fechar]")) return fechar();
  const ab = tg.closest("[data-ctaba]"); if (ab) { ctb.aba = ab.dataset.ctaba; ctb.erro = ""; ctb.aviso = ""; ctb.confCancel = null; ctAoEntrar(); ctFoco(`[data-ctaba="${ctb.aba}"]`); return; }
  const en = tg.closest("[data-ctentrar]"); if (en) {
    en.disabled = true;
    try { const s = await ctApi().entrar(en.dataset.ctentrar); if (s?.redirecionando) return; ctb.sessao = await ctApi().sessao(); ctb.aviso = ""; await ctChecarEnviadas(); ctAoEntrar(); }
    catch (err) { ctb.aviso = t("ct.erroCarregar", { m:ctErro(err) }); drawCtb(); }
    return;
  }
  const tp = tg.closest("[data-cttipo]"); if (tp) { ctb.tipo = tp.dataset.cttipo; drawCtb(); ctFoco(`[data-cttipo="${ctb.tipo}"]`); return; }
  const rm = tg.closest("[data-ctrm]"); if (rm) {
    const x = ctb.imgs.find(y => y.id === rm.dataset.ctrm); if (!x || ctb.enviando) return;
    URL.revokeObjectURL(x.url); ctb.imgs = ctb.imgs.filter(y => y !== x);
    for (const y of ctb.imgs) if (y.dup === "local" && !ctb.imgs.some(z => z !== y && z.sha256 === y.sha256 && !z.dup)) y.dup = null;   // a cópia que sobrou deixa de ser repetida
    ctb.aviso = ""; drawCtb(); return;
  }
  if (tg.closest("#ctenv")) return ctEnviar();
  const ct = tg.closest("[data-ct]")?.dataset.ct;
  if (ct === "sair") { await ctApi().sair().catch(() => {}); ctb.sessao = null; ctb.lista = ctb.fila = null; ctb.recibo = null; if (ctb.aba === "fila") ctb.aba = "enviar"; return drawCtb(); }
  if (ct === "mais") { ctb.recibo = null; drawCtb(); return ctFoco("#ctdrop"); }
  if (ct === "recarregar") return ctCarregar(ctb.aba === "fila" ? "fila" : "minhas");
  if (ct === "simular") { const n = await ctApi().simularExecucao?.(); toast(t("ct.simulado", { n:n || 0 })); return ctCarregar("fila"); }
  const cc = tg.closest("[data-ctcancel]"); if (cc) {
    const id = cc.dataset.ctcancel; if (ctb.confCancel !== id) { ctb.confCancel = id; drawCtb(); return ctFoco(`[data-ctcancel="${id}"]`); }
    ctb.confCancel = null;
    try { await ctApi().cancelar(id); toast(t("ct.cancelado")); ctCarregar("minhas"); }
    catch (err) { ctb.erro = t("ct.erroEnvio", { m:ctErro(err) }); drawCtb(); }
    return;
  }
  const re = tg.closest("[data-ctreenviar]"); if (re) {
    const c = (ctb.lista || []).find(x => x.id === re.dataset.ctreenviar);
    ctb.aba = "enviar"; ctb.recibo = null; ctb.aviso = ""; if (c) { ctb.tipo = CTB.TIPOS_ENVIO.includes(c.kind) ? c.kind : "item"; ctb.nome = c.game_name_guess || ""; }
    drawCtb(); return ctFoco("#ctdrop");
  }
  const ai = tg.closest("[data-ctabrir]"); if (ai) { const nome = ai.dataset.ctabrir; fechar(); busca = nome; ui.ativo = "eq"; if (ehCelular()) ui.view = "painel"; salvar(); render(); setTimeout(() => $("#busca")?.focus(), 0); return; }
  const th = tg.closest("[data-ctth]"); if (th) { (ctb.mod[th.dataset.ctth] ||= {}).img = +th.dataset.i; return drawCtb(); }
  const md = tg.closest("[data-ctm]"); if (md) { const id = md.dataset.id, a = md.dataset.ctm; if (a === "aprovar") return ctModerar(id, "aprovar"); (ctb.mod[id] ||= { img:0, motivo:"ilegivel", nota:"" }).acao = a; drawCtb(); return ctFoco(`[data-ctcard="${id}"] .ctmform select, [data-ctcard="${id}"] .ctmform textarea`); }
  const mv = tg.closest("[data-ctmvolta]"); if (mv) { const s = ctb.mod[mv.dataset.ctmvolta]; if (s) s.acao = null; return drawCtb(); }
  const mc = tg.closest("[data-ctmconf]"); if (mc) { const s = ctb.mod[mc.dataset.ctmconf]; if (s?.acao) return ctModerar(mc.dataset.ctmconf, s.acao); }
}
addEventListener("online", () => { if (ctAberto()) drawCtb(); });
addEventListener("offline", () => { if (ctAberto()) drawCtb(); });
// Volta do login (OAuth) ou atalho do app instalado: ?contrib=1 abre "Enviar itens".
try { const u = new URL(location.href); if (u.searchParams.has("contrib")) { u.searchParams.delete("contrib"); history.replaceState(null, "", u.pathname + (u.search || "") + u.hash); setTimeout(() => modalContrib("enviar"), 0); } } catch {}
