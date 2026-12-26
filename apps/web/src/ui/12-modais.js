// ---------- Modais ----------
function abrir(html, cls = "") { const m = $("#modal"); m.className = cls; m.innerHTML = html; delete m.dataset.m; $("#veu").hidden = false; document.body.classList.add("lock"); m.onclick = m.onchange = m.oninput = null; setTimeout(() => m.focus(), 0); return m; }
function fechar() { $("#veu").hidden = true; document.body.classList.remove("lock"); }
const cab = tit => `<header><h3>${tit}</h3><button class="x" data-fechar aria-label="${t("comum.fechar")}">×</button></header>`;

function modalEpithet() {
  let q = "", foco = estado.sim.epithet || "";
  const draw = () => {
    const lst = cat.epithets.filter(e => semAcento(e.nome).includes(semAcento(q)));
    const e = cat.epithet(foco);
    m.querySelector(".opts").innerHTML = lst.map(x => `<button class="opt ${x.id === foco ? "on" : ""}" data-ep="${x.id}">${x.thumb ? `<img src="${esc(x.thumb)}" alt="">` : ""}<b>${esc(x.nome)}</b><small>${x.ef ? esc(descEf(x.ef)) : t("ep.semEf")}</small></button>`).join("") || `<p class="hint">${t("ep.nenhum")}</p>`;
    m.querySelector(".side").innerHTML = e ? `<h4>${esc(e.nome)}</h4>${e.ef ? `<ul>${Object.entries(e.ef).map(([k, v]) => `<li>${esc(efNome(k))} <b>${v > 0 ? "+" : ""}${fmt(v, 2)}</b></li>`).join("")}</ul>` : `<p class="hint">${t("ep.aindaSem")}</p>`}
      <div class="row"><button class="cap" data-usar="${e.id}" ${e.ef ? "" : "disabled"}>${t("ep.usar")}</button><button class="cap ghost" data-edep="${e.id}">${t("ep.editar")}</button></div><div class="row"><button class="lnk" data-usar="">${t("ep.sem")}</button></div>`
      : `<p class="hint">${t("ep.escolha")}</p><button class="cap ghost" data-edep="">${t("ep.cadastrar")}</button>`;
  };
  const m = abrir(`${cab("Epithets")}<label class="busca"><span>⌕</span><input id="epq" type="search" placeholder="${t("ep.buscar")}" aria-label="${t("ep.buscar")}"></label><div class="split"><div class="opts"></div><div class="side"></div></div>`, "wide");
  draw();
  m.oninput = e => { if (e.target.id === "epq") { q = e.target.value; draw(); } };
  m.onclick = e => {
    if (e.target.closest("[data-fechar]")) return fechar();
    const o = e.target.closest("[data-ep]"); if (o) { foco = o.dataset.ep; draw(); return; }
    const u = e.target.closest("[data-usar]"); if (u) { estado.sim.epithet = u.dataset.usar; salvar(); fechar(); render(); return; }
    const ed = e.target.closest("[data-edep]"); if (ed) editor("epithet", ed.dataset.edep ? cat.epithet(ed.dataset.edep) : null);
  };
}

function modalOrn(slotIni) {
  const pecas = ["arma", ...Catalogo.ORDEM_ROUPAS, "Deco"].filter(s => estado.sim.slots?.[s]);
  if (!pecas.length) return toast(t("mo.equipeArma"));
  let peca = slotIni && pecas.includes(slotIni) ? slotIni : (sel && pecas.includes(sel) ? sel : pecas[0]);
  let furo = 0;
  const m = abrir(`${cab(t("mo.titulo"))}<div class="otabs"></div><div class="obody"></div>`, "wide");
  const draw = () => {
    const tipo = peca === "arma" ? "Weapon" : "Wardrobe"; const n = Catalogo.SLOT[peca].orn;
    estado.sim.orn ||= {}; const lst = estado.sim.orn[peca] || [];
    m.querySelector(".otabs").innerHTML = `<div class="subs">${pecas.map(p => `<button class="${p === peca ? "on" : ""}" data-peca="${p}">${p === "arma" ? "Weapon" : p} <small>${(estado.sim.orn?.[p] || []).filter(Boolean).length}/${Catalogo.SLOT[p].orn}</small></button>`).join("")}</div>`;
    const ops = cat.ornamentosPara(peca);
    m.querySelector(".obody").innerHTML = `<p class="hint">${t("mo.hint", { nome:esc(cat.item(estado.sim.slots[peca]).nome), tipo, ef:t(tipo === "Weapon" ? "mo.efArma" : "mo.efRoupa") })}</p>
      <div class="furos">${Array.from({ length:n }, (_, i) => { const o = cat.ornamento(lst[i]); return `<button class="fur ${i === furo ? "on" : ""}" data-furo="${i}"><span>${t("mo.furo", { n:i + 1 })}</span><b>${esc(o ? o.nome : t("mo.vazio"))}</b>${o ? `<small>${esc(descEf(peca === "arma" ? o.ef_arma : o.ef_roupa))}</small>` : ""}</button>`; }).join("")}</div>
      <div class="row"><button class="cap ghost sm" data-o="esvaziar">${t("mo.esvaziar")}</button><button class="cap ghost sm" data-o="repetir">${t("mo.repetir")}</button><button class="cap ghost sm" data-o="limpar">${t("mo.limpar")}</button></div>
      <h4>${t("mo.para", { tipo })}</h4><div class="opts">${ops.map(o => `<button class="opt" data-orn="${o.id}"><b>${esc(o.nome)} ${o.alvo === "ambos" ? `<span class="ww">Weapon + Wardrobe</span>` : ""}</b><small>${esc(descEf(peca === "arma" ? o.ef_arma : o.ef_roupa))}</small></button>`).join("")}</div>
      <div class="row"><button class="lnk" data-act-orn="novo">${t("orn.cadastrar")}</button></div>`;
  };
  draw();
  m.onclick = e => {
    if (e.target.closest("[data-fechar]")) { fechar(); return; }
    const n = Catalogo.SLOT[peca].orn; estado.sim.orn ||= {}; estado.sim.orn[peca] ||= [];
    const p = e.target.closest("[data-peca]"); if (p) { peca = p.dataset.peca; furo = 0; }
    const f = e.target.closest("[data-furo]"); if (f) furo = +f.dataset.furo;
    const o = e.target.closest("[data-orn]"); if (o) { estado.sim.orn[peca][furo] = o.dataset.orn; furo = Math.min(furo + 1, n - 1); }
    const a = e.target.closest("[data-o]")?.dataset.o;
    if (a === "esvaziar") estado.sim.orn[peca][furo] = "";
    if (a === "repetir" && estado.sim.orn[peca][0]) estado.sim.orn[peca] = Array(n).fill(estado.sim.orn[peca][0]);
    if (a === "limpar") estado.sim.orn[peca] = [];
    if (e.target.closest("[data-act-orn]")) return editor("orn", null);
    salvar(); render(); draw();
  };
}

// fim(id|null): opcional — chamado ao salvar/cancelar em vez de fechar (o lote de prints volta para a lista).
function editor(modo, base, pre, fim) {
  if (pre) base = pre;
  const keys = Object.keys(EFEITOS).filter(k => !/Med$/.test(k));
  const row = (k = "Crit", v = "") => `<div class="efr"><select aria-label="${t("ed.efeito")}">${keys.map(x => `<option value="${x}" ${x === k ? "selected" : ""}>${esc(efNome(x))}</option>`).join("")}</select><input type="text" inputmode="decimal" autocomplete="off" value="${v === "" ? "" : esc(typeof v === "number" ? I18n.fmtCampo(v) : v)}" placeholder="${t("ed.valor")}" aria-label="${t("ed.valorAria")}"><button class="x sm" data-rm aria-label="${t("comum.remover")}">×</button></div>`;
  const efs = (id, ef) => `<div id="${id}">${Object.entries(ef || {}).map(([k, v]) => row(k, v)).join("") || row()}</div><button class="lnk" data-addrow="${id}">${t("ed.addEf")}</button>`;
  const b = base || {};
  const tipos = { arma:t("slot.arma"), Hat:"Hat", Jacket:"Jacket", Pants:"Pants", Wristbands:"Wristbands", Boots:"Boots", Deco:"Deco", Bag:"Bag", Belonging:"Belonging (Cash)", Relic:"Relic" };
  let corpo = `<label class="fld"><span>${t("ed.nome")}</span><input id="e_nome" value="${esc(b.nome || "")}"></label>`;
  if (modo === "item") corpo += `<div class="g2"><label class="fld"><span>${t("ed.tipo")}</span><select id="e_tipo">${Object.entries(tipos).map(([k, n]) => `<option value="${k}" ${(b.tipo || "Relic") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      <label class="fld" id="w_sub"><span>${t("ed.tipoArma")}</span><select id="e_sub">${cat.tipos_arma.map(st => `<option value="${esc(st)}" ${b.subtipo === st ? "selected" : ""}>${esc(st === "Outro" ? t("dados.outro") : st)}</option>`).join("")}</select></label>
      <label class="fld" id="w_par"><span>${t("ed.parBag")}</span><select id="e_par"><option value="12" ${b.par === "12" ? "selected" : ""}>Bag 1/2</option><option value="34" ${b.par === "34" ? "selected" : ""}>Bag 3/4</option><option value="" ${b.par === undefined && base ? "selected" : ""}>${t("ed.qualquer")}</option></select></label>
      <label class="fld" id="w_ref"><span>${t("ed.refLidos")}</span><input id="e_ref" type="text" inputmode="numeric" autocomplete="off" value="${b.refino_ref ?? 0}" aria-label="${t("ed.refAria")}"></label></div>
    <label class="fld"><span>${t("ed.conjunto")}</span><select id="e_set"><option value="">${t("comum.nenhum")}</option>${Object.entries(cat.sets).map(([k, s]) => `<option value="${k}" ${b.set === k ? "selected" : ""}>${esc(nomeD(s.nome))}</option>`).join("")}<option value="__novo" ${b._novoSet ? "selected" : ""}>${t("ed.criarSet")}</option></select></label>
    <div id="e_ns" ${b._novoSet ? "" : "hidden"} class="sub"><label class="fld"><span>${t("ed.nomeSet")}</span><input id="e_sn" value="${esc(b._novoSet?.nome || "")}"></label><label class="fld"><span>${t("ed.pecasVerde")}</span><input id="e_sp" type="text" inputmode="numeric" autocomplete="off" value="${b._novoSet?.pecas || 2}"></label><p class="hint">${t("ed.linhasVerdes")}</p>${efs("e_sl", b._novoSet?.ef)}</div>
    <p class="hint">${t("ed.efPeca")}</p>${efs("e_ef", b.ef)}
    <label class="fld"><span>${t("ed.miniOpc")}</span><input type="file" accept="image/*" id="e_th"></label>`;
  else if (modo === "orn") corpo += `<label class="fld"><span>${t("ed.serveEm")}</span><select id="e_alvo">${[["roupa",t("ed.alvoRoupa")],["arma",t("ed.alvoArma")],["ambos",t("ed.alvoAmbos")]].map(([k, n]) => `<option value="${k}" ${b.alvo === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
    <p class="hint">${t("ed.efArma")}</p>${efs("e_ea", b.ef_arma)}<p class="hint">${t("ed.efRoupa")}</p>${efs("e_er", b.ef_roupa)}`;
  else corpo += `<p class="hint">${t("ed.efEp")}</p>${efs("e_ef", b.ef)}`;
  if (pre) corpo = `<div class="lido">${pre.thumb ? `<img src="${esc(pre.thumb)}" alt="">` : ""}<p>${t("ed.lido")}${pre._aviso ? " " + esc(pre._aviso) : ""}</p></div>` + corpo;
  const m = abrir(`${cab(t(base && !pre ? "ed.titEditar" : "ed.titCad", { o:modo === "orn" ? t("ed.oOrn") : modo === "epithet" ? "Epithet" : t("ed.oItem") }))}${corpo}<div class="bar"><button class="cap ghost" data-fechar>${t("comum.cancelar")}</button><button class="cap" id="e_ok">${t("comum.salvar")}</button></div>`);
  const vis = () => { if (modo !== "item") return; const tp = $("#e_tipo").value; $("#w_sub").hidden = tp !== "arma"; $("#w_par").hidden = tp !== "Bag"; $("#w_ref").hidden = !(tp === "arma" || Catalogo.ORDEM_ROUPAS.includes(tp)); };
  vis();
  let th = b.thumb || null;
  const ler = id => { const ef = {}; $("#" + id)?.querySelectorAll(".efr").forEach(r => { const k = r.querySelector("select").value, v = Motor3.lerNumero(r.querySelector("input").value); if (Number.isFinite(v) && v) ef[k] = (ef[k] || 0) + v; }); return ef; };
  m.onchange = async e => { if (e.target.id === "e_tipo") vis(); if (e.target.id === "e_set") $("#e_ns").hidden = e.target.value !== "__novo"; if (e.target.id === "e_th" && e.target.files[0]) { th = await reduzir(e.target.files[0]); if (!th) toast(t("comum.imgFalhou")); } };
  m.onclick = e => {
    if (e.target.closest("[data-fechar]")) return fim ? fim(null) : fechar();
    if (e.target.dataset.rm !== undefined) return e.target.parentElement.remove();
    if (e.target.dataset.addrow) return $("#" + e.target.dataset.addrow).insertAdjacentHTML("beforeend", row());
    if (e.target.id !== "e_ok") return;
    const nome = $("#e_nome").value.trim(); if (!nome) return $("#e_nome").focus();
    const P = meuPacote(); const id = (!pre && b.id) || "c_" + Date.now().toString(36);
    if (modo === "epithet") { const ef = ler("e_ef"); Catalogo.upsert(P, "epithets", { ...(b._pacote === "custom" ? b : {}), id, nome, ef:Object.keys(ef).length ? ef : null, _mesclar:undefined }); estado.sim.epithet = id; }
    else if (modo === "orn") Catalogo.upsert(P, "ornamentos", { id, nome, alvo:$("#e_alvo").value, ef_arma:ler("e_ea"), ef_roupa:ler("e_er"), ...(b.thumb ? { thumb:b.thumb } : {}) });
    else {
      const tp = $("#e_tipo").value; const novo = { id, nome, tipo:tp, ef:ler("e_ef") };
      if (tp === "arma") novo.subtipo = $("#e_sub").value;
      if (tp === "Bag" && $("#e_par").value) novo.par = $("#e_par").value;
      if (tp === "arma" || Catalogo.ORDEM_ROUPAS.includes(tp)) { novo.refino_ref = Math.max(0, Math.min(tp === "arma" ? Motor3.REF_MAX_ARMA : Motor3.REF_MAX_ROUPA, Motor3.lerInt($("#e_ref").value) || 0)); if (tp === "arma") novo.scroll_ref = 0; }
      let set = $("#e_set").value;
      if (set === "__novo") { const sid = "cs_" + Date.now().toString(36); const linhas = Object.entries(ler("e_sl")).map(([k, v]) => ({ [k]:v })); Catalogo.upsert(P, "sets", { id:sid, nome:$("#e_sn").value.trim() || nome, categoria:Catalogo.GRUPO_DO_TIPO[tp], ativacao:{ [Math.max(1, Motor3.lerInt($("#e_sp").value) || 2)]:linhas.length }, linhas }); set = sid; }
      if (set) novo.set = set; if (th) novo.thumb = th;
      Catalogo.upsert(P, "itens", novo);
    }
    for (const k in P) if (Array.isArray(P[k])) P[k].forEach(r => { if (r && r._mesclar === undefined) delete r._mesclar; });
    const v = Catalogo.validarPacote(P); if (!v.ok) { toast(t("ed.naoSalvei", { c:v.erros[0].caminho, m:v.erros[0].msg })); return; }
    recarregarCatalogo();
    if (fim) { salvar(); render(); toast(t("ed.salvo")); return fim(id); }
    if (pre && modo === "item" && sel && Catalogo.SLOT[sel]) { const r = Motor3.equipar(estado.sim, cat, sel, id); if (r.ok) { estado.sim = r.build; salvar(); fechar(); render(); return toast(t("ed.cadEquip", { slot:NOME_SLOT[sel] || sel })); } }
    salvar(); fechar(); render(); toast(t(pre ? "ed.cadBag" : "ed.salvo"));
  };
}

