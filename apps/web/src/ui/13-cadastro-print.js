// ---------- Cadastro por print (Ctrl+V, arrastar ou enviar) ----------
let sampleP = null; const getSample = () => (sampleP ||= (window.claude?.use ? window.claude.use("sample").catch(() => null) : Promise.resolve(null)));
const CHAVES_PRINT = Object.keys(EFEITOS).filter(k => !/Med$|Pct2$/.test(k));
function imgDeBlob(blob) { return new Promise((res, rej) => { const u = URL.createObjectURL(blob); const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = u; }); }
async function recortarIcone(img, box) {
  const c = document.createElement("canvas"); c.width = c.height = 96; const g = c.getContext("2d");
  let [x, y, w, h] = box && box.length === 4 ? [box[0] * img.width, box[1] * img.height, box[2] * img.width, box[3] * img.height] : [img.width * 0.02, img.height * 0.02, Math.min(img.width, img.height) * 0.15, Math.min(img.width, img.height) * 0.15];
  const s = Math.max(8, Math.min(w, h)); g.drawImage(img, x, y, s, s, 0, 0, 96, 96); return c.toDataURL("image/webp", 0.85);
}
const PROMPT_PRINT = `Você lê prints de tooltip do jogo 9Dragons Awaken e devolve SÓ um JSON.
Campos: {"categoria":"item"|"ornamento"|"epithet","nome":string,"tipo":"arma"|"Hat"|"Jacket"|"Pants"|"Wristbands"|"Boots"|"Deco"|"Bag"|"Belonging"|"Relic","subtipo":(arma: Spear|Axe|Sword|Saber|Staff|Polearm|Bracer|Wheel|Dagger|Gloves|Fan),"par":(bag: "12" se Bag 1/2, "34" se Bag 3/4),"refino":(número +N no ícone/nome, senão 0),"ef":{efeitos por peça},"set":{"nome":string,"pecas":número de peças do conjunto,"ef":{linhas verdes do conjunto}} ou null,"alvo":(ornamento: "arma"|"roupa"|"ambos"),"ef_arma":{},"ef_roupa":{},"icone":[x,y,largura,altura] do quadrado do ícone do item em frações da imagem (0..1)}.
Chaves de efeito permitidas: ${CHAVES_PRINT.join(", ")}.
Regras: "X/10000" vira X/100 (porcentagem); "X/1000 of Damage absorbed into Life" vira AbsHP X/10; "Damage increases by X% on Critical Hit" é CritDmg; "Critical Rate" é Crit; "Critical Defense" é CritDef; "Weapon Damage increased by X%" é WD; "Physical/Chi Kung Damage" é PCKDmg; "Increases YYSB Damage" é YYSB; "All Resistance increases by N" é Res e "by N%" é ResPct; "All Attribution" é Attr; "Maximum Life" é Life; "Maximum Vital Energy" é Vital. Texto roxo/branco é por peça (ef); verde é bônus de conjunto (set.ef); ignore linhas cinza de conjunto inativas só se não souber os valores, e linhas de Sealed Extension rosa. Linhas sem chave: ignore. Números sem separador de milhar.`;
// Lote de prints (amigo ajudando a cadastrar): várias imagens de uma vez (Ctrl+V repetido, arrastar ou escolher várias),
// no máximo LOTE_MAX por lote; cada uma é reduzida (≤ 1600 px no lado maior e ≤ 2 MB) antes da leitura, uma por vez.
const LOTE_MAX = 10, LOTE_LADO = 1600, LOTE_BYTES = 2 * 1024 * 1024;
let lote = null;   // { itens:[{ id, blob, url, estado:"fila"|"lendo"|"lido"|"erro"|"salvo", r, th, msg, nome }], lendo, prog, aviso }
const kb = n => fmt(Math.max(1, Math.round(n / 1024))) + " KB";
async function prepararImagem(file) {
  const img = await imgDeBlob(file).catch(() => null); if (!img || !img.width) return { erro:"pl.naoImg" };
  let k = Math.min(1, LOTE_LADO / Math.max(img.width, img.height)), q = 0.92;
  for (let tent = 0; tent < 8; tent++) {
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise(res => c.toBlob(res, "image/jpeg", q));
    if (b && b.size <= LOTE_BYTES) return { blob:b, w:c.width, h:c.height };
    if (q > 0.6) q -= 0.12; else k *= 0.8;
  }
  return { erro:"pl.grande" };
}
async function adicionarAoLote(files) {
  const imgs = [...(files || [])].filter(f => f && String(f.type || "").startsWith("image/"));
  if (!lote) lote = { itens:[], lendo:false, prog:null, aviso:"" };
  if (!imgs.length) { modalLote(); return; }
  const livres = Math.max(0, LOTE_MAX - lote.itens.length), aceitas = imgs.slice(0, livres), fora = imgs.length - aceitas.length;
  const avisos = [];
  let foraDepois = 0;
  for (const f of aceitas) {
    const r = await prepararImagem(f);
    if (r.erro) { avisos.push(t(r.erro)); continue; }
    // Outro Ctrl+V/arrasto pode ter enchido o lote (ou "Novo lote" zerado) enquanto esta imagem era reduzida: confere de novo.
    if (!lote) lote = { itens:[], lendo:false, prog:null, aviso:"" };
    if (lote.itens.length >= LOTE_MAX) { foraDepois++; continue; }
    lote.itens.push({ id:"l" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), blob:r.blob, url:URL.createObjectURL(r.blob), estado:"fila", tam:r.blob.size });
  }
  if (fora + foraDepois) avisos.unshift(t("pl.cheio", { max:LOTE_MAX, n:fora + foraDepois }));
  lote.aviso = avisos.join(" ");
  modalLote();
}
// Resultado da leitura → [modo do editor, dados pré-preenchidos].
function preDeLeitura(x) {
  const r = x.r || {}, th = x.th || null;
  if (r.categoria === "epithet") return ["epithet", { nome:r.nome || "", ef:r.ef || {}, thumb:th }];
  if (r.categoria === "ornamento") return ["orn", { nome:r.nome || "", alvo:["arma", "roupa", "ambos"].includes(r.alvo) ? r.alvo : "ambos", ef_arma:r.ef_arma || {}, ef_roupa:r.ef_roupa || {}, thumb:th }];
  const ex = r.nome && cat.itens.find(i => i.nome.toLowerCase() === String(r.nome).toLowerCase());
  return ["item", { nome:r.nome || "", tipo:r.tipo || "Relic", subtipo:r.subtipo, par:r.par, refino_ref:+r.refino || 0, ef:r.ef || {}, thumb:th,
    _novoSet:r.set && r.set.ef && Object.keys(r.set.ef).length ? { nome:r.set.nome || "", pecas:+r.set.pecas || 2, ef:r.set.ef } : null,
    _aviso:ex ? t("pr.jaExiste", { nome:ex.nome }) : "" }];
}
// Salva direto (sem abrir o editor) com as mesmas regras do editor. Retorna o id ou null (nada muda se o pacote ficar inválido).
function salvarLido(modo, b) {
  const nome = String(b.nome || "").trim(); if (!nome) return null;
  const P = meuPacote(), bak = clone(P), id = "c_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
  const limpo = ef => { const o = {}; for (const [k, v] of Object.entries(ef || {})) { const n = typeof v === "number" ? v : Motor3.lerNumero(String(v)); if (Object.hasOwn(EFEITOS, k) && !/Med$/.test(k) && Number.isFinite(n) && n) o[k] = n; } return o; };
  const thOk = b.thumb && Catalogo.validarThumb(b.thumb).ok ? { thumb:b.thumb } : {};
  if (modo === "epithet") { const ef = limpo(b.ef); Catalogo.upsert(P, "epithets", { id, nome, ef:Object.keys(ef).length ? ef : null }); }
  else if (modo === "orn") Catalogo.upsert(P, "ornamentos", { id, nome, alvo:b.alvo, ef_arma:limpo(b.ef_arma), ef_roupa:limpo(b.ef_roupa), ...thOk });
  else {
    const TIPOS = ["arma", "Hat", "Jacket", "Pants", "Wristbands", "Boots", "Deco", "Bag", "Belonging", "Relic"];
    const tp = TIPOS.includes(b.tipo) ? b.tipo : "Relic"; const novo = { id, nome, tipo:tp, ef:limpo(b.ef), ...thOk };
    if (tp === "arma") novo.subtipo = cat.tipos_arma.includes(b.subtipo) ? b.subtipo : cat.tipos_arma[0];
    if (tp === "Bag" && (b.par === "12" || b.par === "34")) novo.par = b.par;
    if (tp === "arma" || Catalogo.ORDEM_ROUPAS.includes(tp)) { novo.refino_ref = Math.max(0, Math.min(tp === "arma" ? Motor3.REF_MAX_ARMA : Motor3.REF_MAX_ROUPA, Math.round(+b.refino_ref || 0))); if (tp === "arma") novo.scroll_ref = 0; }
    if (b._novoSet) { const sid = "cs_" + id.slice(2); const linhas = Object.entries(limpo(b._novoSet.ef)).map(([k, v]) => ({ [k]:v }));
      if (linhas.length) { Catalogo.upsert(P, "sets", { id:sid, nome:String(b._novoSet.nome || "").trim() || nome, categoria:Catalogo.GRUPO_DO_TIPO[tp], ativacao:{ [Math.max(1, Math.round(+b._novoSet.pecas || 2))]:linhas.length }, linhas }); novo.set = sid; } }
    Catalogo.upsert(P, "itens", novo);
  }
  const v = Catalogo.validarPacote(P);
  if (!v.ok) { for (const k of Object.keys(P)) delete P[k]; Object.assign(P, bak); return null; }
  return id;
}
async function lerLote() {
  if (!lote || lote.lendo) return;
  const fila = lote.itens.filter(x => x.estado === "fila" || x.estado === "erro"); if (!fila.length) return;
  const sample = await getSample();
  if (!sample) { lote.aviso = t("pr.indisp"); return drawLote(); }
  lote.lendo = true; lote.aviso = "";
  for (let i = 0; i < fila.length; i++) {
    const x = fila[i]; if (!lote || !lote.itens.includes(x)) continue;
    x.estado = "lendo"; x.msg = ""; lote.prog = { i:i + 1, n:fila.length }; drawLote();
    try {
      const r = await sample.json(PROMPT_PRINT, { images:[x.blob], modelTier:"default" });
      const img = await imgDeBlob(x.blob).catch(() => null);
      x.r = r && typeof r === "object" ? r : {}; x.th = img ? await recortarIcone(img, x.r.icone) : null; x.estado = "lido";
    } catch (err) {
      x.estado = "erro"; x.msg = err?.code === "not_granted" ? "pr.perm" : err?.code === "rate_limited" ? "pr.limite" : "pr.falhou";
      if (err?.code === "not_granted" || err?.code === "rate_limited") { lote.aviso = t(x.msg); break; }
    }
  }
  if (lote) { lote.lendo = false; lote.prog = null; drawLote(); }
}
function linhaLote(x, n) {
  const r = x.r || {}; const [modo, pre] = x.estado === "lido" || x.estado === "salvo" ? preDeLeitura(x) : [null, null];
  const tipo = modo === "orn" ? t("pl.tOrn") : modo === "epithet" ? "Epithet" : pre ? (pre.tipo === "arma" ? (pre.subtipo || "Weapon") : pre.tipo) : "";
  const nEf = pre ? Object.keys(pre.ef || {}).length + Object.keys(pre.ef_arma || {}).length + Object.keys(pre.ef_roupa || {}).length : 0;
  const st = { fila:t("pl.stFila"), lendo:t("pr.lendo"), erro:t(x.msg || "pr.falhou"), salvo:t("pl.stSalvo"),
    lido:pre && pre.nome ? t("pl.stLido", { tipo, n:nEf }) : t("pl.stSemNome") }[x.estado];
  const nome = x.estado === "salvo" ? x.nome : pre?.nome || t("pl.printN", { n });
  const acoes = x.estado === "salvo" ? `<span class="lok" aria-hidden="true">✓</span>`
    : x.estado === "lendo" ? "" : `<button class="cap ghost sm" data-lrev="${x.id}">${t(x.estado === "lido" ? "pl.revisar" : "pr.mao")}</button><button class="x sm" data-lrm="${x.id}" aria-label="${esc(t("pl.remover", { n }))}">×</button>`;
  return `<div class="lrow st-${x.estado}"><span class="lpv">${x.th ? `<img src="${esc(x.th)}" alt="">` : `<img src="${esc(x.url)}" alt="">`}</span>
    <div class="linf"><b>${esc(nome)}</b><small>${esc(st)} · ${kb(x.tam || 0)}</small></div><div class="lact">${acoes}</div></div>`;
}
function drawLote() {
  const m = $("#modal"); if (!lote || $("#veu").hidden || m.dataset.m !== "lote" || !m.querySelector("#lotel")) return;
  const L = lote.itens, nFila = L.filter(x => x.estado === "fila" || x.estado === "erro").length, nLido = L.filter(x => x.estado === "lido" && preDeLeitura(x)[1].nome).length;
  m.querySelector("#lav").textContent = lote.aviso || ""; m.querySelector("#lav").hidden = !lote.aviso;
  m.querySelector("#lst").textContent = lote.prog ? t("pl.progresso", { i:lote.prog.i, n:lote.prog.n }) : L.length ? t("pl.contagem", { n:L.length, max:LOTE_MAX }) : t("pl.vazio");
  m.querySelector("#lotel").innerHTML = L.map((x, i) => linhaLote(x, i + 1)).join("");
  m.querySelector("#drop").classList.toggle("cheio", L.length >= LOTE_MAX);
  const bl = m.querySelector("#ller"); bl.disabled = !nFila || lote.lendo; bl.textContent = lote.lendo ? t("pr.lendo") : t("pl.lerTodos", { n:nFila });
  const bs = m.querySelector("#lsalvar"); bs.disabled = !nLido || lote.lendo; bs.textContent = t("pl.salvarTodos", { n:nLido });
  m.querySelector("#llimpar").disabled = !L.length || lote.lendo;
}
function modalLote() {
  if (!lote) lote = { itens:[], lendo:false, prog:null, aviso:"" };
  const m = abrir(`${cab(t("pr.titulo"))}<p class="hint">${t("pl.hint", { max:LOTE_MAX })}</p>
    <label class="drop" id="drop"><b>${t("pr.drop")}</b><small>${t("pl.limites", { max:LOTE_MAX })}</small><input type="file" accept="image/*" multiple id="pfile" hidden></label>
    <p class="erro" id="lav" role="alert" hidden></p><p class="hint" id="lst" aria-live="polite"></p>
    <div class="lotel" id="lotel"></div>
    <div class="bar"><button class="cap ghost" id="llimpar">${t("pl.limpar")}</button><button class="cap ghost" id="lsalvar"></button><button class="cap" id="ller"></button></div>
    <div class="lenv lctb"><div><b>${t("ct.lote")}</b><small>${t("ct.loteTxt")}</small></div><button class="cap" id="lctb">${t("ct.loteBtn")}</button></div>
    <div class="lenv"><div><b>${t("pl.envTit")}</b><small>${t("pl.envCurto")}</small></div><button class="cap ghost" id="lenv">${t("pl.envBtn")}</button></div>`, "wide");
  m.dataset.m = "lote";
  drawLote();
  m.onchange = e => { if (e.target.id === "pfile" && e.target.files.length) { const f = [...e.target.files]; e.target.value = ""; adicionarAoLote(f); } };
  const d = $("#drop"); d.ondragover = e => { e.preventDefault(); d.classList.add("on"); }; d.ondragleave = () => d.classList.remove("on");
  d.ondrop = e => { e.preventDefault(); d.classList.remove("on"); adicionarAoLote(e.dataTransfer.files); };
  m.onclick = e => {
    if (e.target.closest("[data-fechar]")) return fechar();
    if (e.target.closest("#lenv")) return modalEnvio(true);
    if (e.target.closest("#lctb")) return modalContrib("enviar", { recomecar:true, arquivos:lote.itens.map((x, i) => new File([x.blob], `print-${i + 1}.jpg`, { type:x.blob.type || "image/jpeg" })) });
    if (e.target.closest("#ller")) return lerLote();
    if (e.target.closest("#llimpar")) { if (lote.lendo) return; lote.itens.forEach(x => URL.revokeObjectURL(x.url)); lote = null; return modalLote(); }
    const rm = e.target.closest("[data-lrm]"); if (rm) { const x = lote.itens.find(y => y.id === rm.dataset.lrm); if (x && x.estado !== "lendo") { URL.revokeObjectURL(x.url); lote.itens = lote.itens.filter(y => y !== x); lote.aviso = ""; } return drawLote(); }
    const rv = e.target.closest("[data-lrev]"); if (rv) { const x = lote.itens.find(y => y.id === rv.dataset.lrev); if (!x) return;
      const [modo, pre] = x.estado === "lido" ? preDeLeitura(x) : ["item", { tipo:"Relic", thumb:x.th || null, _aviso:t("pr.icone") }];
      const thP = !pre.thumb ? imgDeBlob(x.blob).then(img => recortarIcone(img)).catch(() => null) : Promise.resolve(pre.thumb);
      thP.then(th => editor(modo, null, { ...pre, thumb:th }, id => { if (id) { x.estado = "salvo"; x.nome = (modo === "orn" ? cat.ornamento(id) : modo === "epithet" ? cat.epithet(id) : cat.item(id))?.nome || pre.nome; } modalLote(); }));
      return; }
    if (e.target.closest("#lsalvar")) { let n = 0, f = 0;
      for (const x of lote.itens.filter(y => y.estado === "lido")) { const [modo, pre] = preDeLeitura(x); if (!pre.nome) continue; const id = salvarLido(modo, pre); if (id) { x.estado = "salvo"; x.nome = pre.nome; n++; } else f++; }
      recarregarCatalogo(); salvar(); render(); lote.aviso = f ? t("pl.falhasSalvar", { n:f }) : ""; drawLote(); toast(t("pl.salvos", { n })); }
  };
}
async function modalPrint(blob) { if (blob) return adicionarAoLote([blob]); modalLote(); }
