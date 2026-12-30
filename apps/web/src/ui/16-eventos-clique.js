document.addEventListener("click", e => {
  const tg = e.target;
  const lgb = tg.closest("[data-lang]"); if (lgb) { trocarIdioma(lgb.dataset.lang); $("#lang")?.focus(); return; }
  if (tg.closest("#lang")) { if ($("#langm").hidden) abrirMenuIdioma(); else fecharMenuIdioma(); return; }
  if (!tg.closest("#langm")) fecharMenuIdioma();
  if (tg.id === "veu") return fechar();
  // Clique fora do cartão flutuante (e fora dos slots) fecha, mesmo fixo. Modais e o aviso não contam como "fora".
  if (pop && tg.isConnected && !tg.closest("#eqpop, .cell[data-slot], #veu, #toast")) fecharPop();
  if (!tg.closest("#modal") && cxClick(tg)) return;
  if (!tg.closest("#modal") && (slClick(tg) || lnClick(tg))) return;
  const c = tg.closest(".cell[data-slot]");
  if (c) { const s = c.dataset.slot, temItem = !!cat.item(estado.sim.slots?.[s]);
    const aberto = pop && pop.slot === s && pop.modo !== "hover" && pop.modo !== "foco";
    if (!pop || pop.slot !== s) { slEd = null; lnEd = null; rfEd = null; if (ornAlvo?.onde === "det") ornAlvo = null; }
    if (temItem && aberto && sel === s) { sel = null; fecharPop(); salvar(); render(); return; }   // 2º clique no mesmo slot fecha
    sel = temItem ? s : (sel === s ? null : s);
    if (temItem) { clearTimeout(popTimer); pop = { slot:s, modo:!ptrFino.matches ? "toque" : e.detail === 0 ? "teclado" : "click" }; } else fecharPop();
    if (sel) { ui.aba = abaDoSlot(sel); ui.ativo = "eq"; const tp = Catalogo.SLOT[sel].tipo; ui.filtro = Catalogo.ORDEM_ROUPAS.includes(tp) ? tp : "todas"; if (Catalogo.SLOT[sel].orn && estado.sim.slots?.[sel]) { ornPeca = sel; ornFuro = null; } esconderTip(true); if (matchMedia("(max-width:760px)").matches && !cat.item(estado.sim.slots?.[sel])) ui.view = "painel"; } salvar(); render();
    if (pop?.modo === "teclado") setTimeout(() => $("#eqpop")?.querySelector("button:not(.gx), input")?.focus(), 0); return; }
  const rfo = tg.closest("[data-rfopen]"); if (rfo) { rfEd = rfEd === rfo.dataset.rfopen ? null : rfo.dataset.rfopen; render(); if (rfEd) [...document.querySelectorAll(`.gre [data-rfset="${rfEd}"].on`)].find(x => x.offsetParent)?.focus(); else [...document.querySelectorAll(`.gcrf[data-rfopen="${rfo.dataset.rfopen}"]`)].find(x => x.offsetParent)?.focus(); return; }
  const rfs = tg.closest("[data-rfset]"); if (rfs) { const s = rfs.dataset.rfset; const er = Motor3.estadoRefino(estado.sim, cat).find(x => x.slot === s); if (!er) return; estado.sim = Motor3.definirRefino(estado.sim, s, +rfs.dataset.v); salvar(); render(); [...document.querySelectorAll(`[data-rfset="${s}"][data-v="${rfs.dataset.v}"]`)].find(x => x.offsetParent)?.focus(); return; }
  const rsc = tg.closest("[data-rfsc]"); if (rsc) { const s = rsc.dataset.rfsc; const er = Motor3.estadoRefino(estado.sim, cat).find(x => x.slot === s); if (!er) return; estado.sim = Motor3.definirRefino(estado.sim, s, er.nivel, +rsc.dataset.v); salvar(); render(); [...document.querySelectorAll(`[data-rfsc="${s}"][data-v="${rsc.dataset.v}"]`)].find(x => x.offsetParent)?.focus(); return; }
  const rf = tg.closest("[data-rf]");
  if (rf) { const s = rf.dataset.rf, k = rf.dataset.k, d = +rf.dataset.d; const er = Motor3.estadoRefino(estado.sim, cat).find(x => x.slot === s); if (!er) return;
    estado.sim = k === "scroll" ? Motor3.definirRefino(estado.sim, s, er.nivel, (er.scroll ?? 0) + d) : Motor3.definirRefino(estado.sim, s, er.nivel + d); salvar(); render(); return; }
  const rt = tg.closest("[data-rt]"); if (rt) { estado.sim.refTipo ||= {}; const it = cat.item(estado.sim.slots[rt.dataset.rt]); if (rt.dataset.v === it?.refino_linhas?.tipo) delete estado.sim.refTipo[rt.dataset.rt]; else estado.sim.refTipo[rt.dataset.rt] = rt.dataset.v; salvar(); render(); return; }
  const ab = tg.closest("[data-aba]"); if (ab) { ui.aba = ab.dataset.aba; ui.filtro = "todas"; esconderTip(true); salvar(); render(); return; }
  const ct = tg.closest("[data-cat]"); if (ct) { ui.filtro = ui.filtro === ct.dataset.cat ? "todas" : ct.dataset.cat; esconderTip(true); salvar(); render(); return; }
  const sq = tg.closest("[data-sq],[data-ornq]");
  if (sq) { const k = sq.dataset.sq ?? "o:" + sq.dataset.ornq; if (pin === k && e.detail < 2) { esconderTip(true); return; } document.querySelectorAll(".sq.pin[data-sq],.sq.pin[data-ornq]").forEach(x => x.classList.remove("pin")); pin = k; sq.classList.add("pin"); mostrarTip(k, true, sq); return; }
  const pc = tg.closest("[data-peca2]"); if (pc) { ornPeca = pc.dataset.peca2; ornFuro = null; renderBau(); return; }
  const fu = tg.closest("[data-furo2]"); if (fu) { ornFuro = +fu.dataset.furo2; renderBau(); return; }
  const ao = tg.closest("[data-aplorn]"); if (ao) { aplicarOrn(ao.dataset.aplorn); return; }
  const eo = tg.closest("[data-editorn]"); if (eo) { esconderTip(true); return editor("orn", cat.ornamento(eo.dataset.editorn)); }
  const eq = tg.closest("[data-eq]"); if (eq) { equiparDoBau(eq.dataset.eq); return; }
  if (pin && !tg.closest("#tip")) esconderTip(true);
  const tr = tg.closest("[data-tirar]"); if (tr) { estado.sim = Motor3.equipar(estado.sim, cat, tr.dataset.tirar, null).build; salvar(); render(); return; }
  const ed = tg.closest("[data-edit]"); if (ed) { esconderTip(true); return editor("item", cat.item(ed.dataset.edit)); }
  const nv = tg.closest("[data-view]"); if (nv && nv.closest("#nav")) { ui.view = nv.dataset.view; salvar(); render(); scrollTo(0, 0); return; }
  const pn = tg.closest("[data-pn]"); if (pn) { const id = pn.dataset.pn; const doRail = !!pn.closest("#rail"); abrirPainel(id, true); if (doRail) $(`#rail [data-pn="${id}"]`)?.focus(); return; }
  const ofu = tg.closest("[data-ofu]"); if (ofu) { const k = { slot:ofu.dataset.ofu, i:+ofu.dataset.i, onde:ofu.dataset.onde || "pn" }; ornAlvo = ornAlvo && ornAlvo.slot === k.slot && ornAlvo.i === k.i && ornAlvo.onde === k.onde ? null : k; ornBusca = ""; render(); return; }
  const oap = tg.closest("[data-oaplic]"); if (oap && ornAlvo) { const { slot, i } = ornAlvo; const n = Catalogo.SLOT[slot].orn; estado.sim.orn ||= {}; const l = estado.sim.orn[slot] = [...(estado.sim.orn[slot] || [])]; while (l.length < n) l.push(""); l[i] = oap.dataset.oaplic;
    const prox = Array.from({ length:n }, (_, j) => j).find(j => !l[j]); ornAlvo = prox === undefined ? null : { slot, i:prox, onde:ornAlvo.onde }; salvar(); render(); toast(t("tip.ornEmSlot", { orn:cat.ornamento(oap.dataset.oaplic)?.nome, slot:NOME_SLOT[slot], n:i + 1 })); return; }
  const oac = tg.closest("[data-oact]")?.dataset.oact;
  if (oac && ornAlvo) { const { slot, i } = ornAlvo; const n = Catalogo.SLOT[slot].orn; estado.sim.orn ||= {}; const l = [...(estado.sim.orn[slot] || [])]; while (l.length < n) l.push("");
    if (oac === "fechar") ornAlvo = null;
    if (oac === "esvaziar") { l[i] = ""; estado.sim.orn[slot] = l; }
    if (oac === "repetir") { const v = l[i] || l[0]; if (v) { estado.sim.orn[slot] = Array(n).fill(v); toast(t("tip.ornNos", { orn:cat.ornamento(v)?.nome, n, slot:NOME_SLOT[slot] })); } }
    salvar(); render(); return; }
  const act = tg.closest("[data-act]")?.dataset.act;
  if (act === "ornpainel") { const s2 = tg.closest("[data-slot-orn]")?.dataset.slotOrn; if (s2) { const l = estado.sim.orn?.[s2] || []; const v = Array.from({ length:Catalogo.SLOT[s2].orn }, (_, j) => j).find(j => !l[j]); ornAlvo = { slot:s2, i:v ?? 0 }; } return abrirPainel("orn"); }
  if (act === "nivel") { LS.set("elxAba", "base"); return abrirPainel("elx"); }
  if (act === "epithet") return modalEpithet();
  if (act === "orn") return modalOrn(tg.closest("[data-slot-orn]")?.dataset.slotOrn);
  if (act === "popx") { sel = null; ui.filtro = "todas"; fecharPop(true); render(); return; }
  if (act === "limpasel") { sel = null; slEd = null; ui.filtro = "todas"; render(); return; }
  if (act === "tipx") { esconderTip(true); return; }
  const vt = tg.closest(".stats .sr b[title], .stats .sr[title]"); if (vt && matchMedia("(hover:none)").matches) { toast(vt.getAttribute("title"), 6000); return; }
  if (act === "naocalc") { ui.naoCalc = !ui.naoCalc; salvar(); render(); return; }
  if (act === "bagx") { sel = null; ui.filtro = "todas"; busca = ""; esconderTip(true); if (ehCelular()) ui.view = "pers"; salvar(); render(); return; }
  if (act === "baghelp") return toast(t("bag.ajuda"));
  if (act === "cbinfo") return toast(t("cb.infoTxt"), 9000);
  if (act === "novoorn") return editor("orn", null);
  if (act === "novo") return editor("item", null);
  if (act === "print") return modalPrint();
  if (act === "pacotes") return modalPacotes();
  if (tg.closest("#desfazer")) { const nv = estado.sim.nivel !== estado.atual.nivel; estado.sim = clone(estado.atual); salvar(); render(); toast(nv ? t("mn.desfeitoNivel", { n:estado.sim.nivel }) : t("mn.desfeito")); }
  if (tg.closest("#mais")) menuMais();
});
document.addEventListener("dblclick", e => {
  const sq = e.target.closest("[data-sq]"); if (sq) { esconderTip(true); equiparDoBau(sq.dataset.sq); return; }
  const so = e.target.closest("[data-ornq]"); if (so) { esconderTip(true); aplicarOrn(so.dataset.ornq); }
});
const ptrFino = matchMedia("(hover:hover) and (pointer:fine)");
