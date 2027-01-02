// Cartão flutuante do equipado: abre ao passar o mouse no slot; fecha ao sair do slot e do cartão (se não estiver fixo).
document.addEventListener("mouseover", e => {
  if (!ptrFino.matches || arr?.on) return; const tg = e.target;
  const cell = tg.closest?.(".cell[data-slot]");
  if (arrSolto && cell?.dataset.slot === arrSolto) return;
  if (cell && cat.item(estado.sim.slots?.[cell.dataset.slot])) {
    popSobre = true; clearTimeout(popTimer); const s = cell.dataset.slot;
    if (!pop) { popAlvo = null; clearTimeout(popTroca); abrirPop(s, "hover"); return; }
    // Já aberto para outro slot: só troca se o mouse PARAR neste slot (passar por cima a caminho do cartão não troca).
    if (pop.slot !== s && !popFixo() && pop.modo !== "toque") {
      if (popAlvo !== s) { popAlvo = s; clearTimeout(popTroca); popTroca = setTimeout(() => { if (popAlvo === s && pop && pop.slot !== s && !popFixo() && pop.modo !== "toque" && cat.item(estado.sim.slots?.[s])) abrirPop(s, "hover"); }, 170); }
    } else { popAlvo = null; clearTimeout(popTroca); }
    return;
  }
  popAlvo = null; clearTimeout(popTroca);
  if (tg.closest?.("#eqpop")) { popSobre = true; clearTimeout(popTimer); return; }
  popSobre = false; if (pop) agendarFecharPop();
});
document.documentElement.addEventListener("mouseleave", () => { popSobre = false; if (pop) agendarFecharPop(); });
document.addEventListener("focusin", e => {
  const tg = e.target; if (popSemFoco || (!pop && !tg.closest?.(".cell[data-slot]"))) return;
  const cell = tg.closest?.(".cell[data-slot]");
  // Só foco por teclado (Tab): com o ponteiro pressionado quem decide é o clique/toque.
  if (cell && !ptrPress && cat.item(estado.sim.slots?.[cell.dataset.slot]) && (!pop || (pop.slot !== cell.dataset.slot && !popFixo()))) { abrirPop(cell.dataset.slot, "foco"); return; }
  if (pop && pop.modo === "foco" && !cell && !tg.closest?.("#eqpop, #veu")) fecharPop();
});
addEventListener("resize", () => posPop());
// A rodinha do mouse nunca muda um número: tira o foco de qualquer campo numérico que ainda seja type=number (modais).
document.addEventListener("wheel", e => { const t = e.target; if (t.matches?.("input[type=number]") && document.activeElement === t) t.blur(); }, { passive:true, capture:true });
// Ao entrar num campo numérico, seleciona o conteúdo (digitar já substitui) — só se nada foi digitado ainda.
document.addEventListener("focusin", e => { const t = e.target; if (!t.matches?.("[data-chi],[data-pel],[data-cxedv],[data-cxtotal],[data-nivel],[data-com],[data-slval]")) return; const v0 = t.value; setTimeout(() => { if (document.activeElement === t && t.value === v0) t.select?.(); }, 0); });
addEventListener("resize", () => { if (ui.ativo === "eq" && colsBag() !== colsCache) renderBau(); });
document.addEventListener("change", e => { if (e.target.dataset?.ordem !== undefined) { ui.ordem = e.target.value; LS.set("ui3", ui); renderBau(); } });
document.addEventListener("input", e => { if (e.target.dataset?.ornbusca !== undefined) { ornBusca = e.target.value; render(); return; } if (e.target.dataset?.slbusca !== undefined) { slBusca = e.target.value; render(); return; } if (e.target.dataset?.lnbusca !== undefined) { lnBusca = e.target.value; render(); return; } if (e.target.id === "busca") { busca = e.target.value; const pos = e.target.selectionStart; renderBau(); const i = $("#busca"); i.focus(); i.setSelectionRange(pos, pos); } });
document.addEventListener("change", async e => {
  const th = e.target.dataset?.thumb;
  if (th && e.target.files[0]) { const d = await reduzir(e.target.files[0]); if (!d) return toast(t("comum.imgFalhou")); const r = Catalogo.definirThumb(meuPacote(), th, d); if (!r.ok) return toast(r.msg); recarregarCatalogo(); salvar(); render(); toast(t("mn.miniSalva")); }
  const d = e.target.dataset || {};
  if (!e.target.closest("#modal")) { adiarRender = ptrPress; let feito; try { feito = slChange(e.target) || lnChange(e.target) || cxChange(e.target); } finally { adiarRender = false; } if (feito) return; }
  if (e.target.id === "arq" && e.target.files[0]) { importar(await e.target.files[0].text()); e.target.value = ""; }
});
document.addEventListener("keydown", e => {
  if (!$("#langm").hidden && e.target.closest?.("#langm,#lang")) {   // menu de idioma: Esc fecha, setas andam
    if (e.key === "Escape" || e.key === "Tab") { if (e.key === "Escape") e.preventDefault(); return fecharMenuIdioma(e.key === "Escape"); }
    const bs = [...document.querySelectorAll("#langm button")], i = bs.indexOf(document.activeElement);
    const nx = { ArrowDown:i + 1, ArrowUp:i - 1, Home:0, End:bs.length - 1 }[e.key];
    if (nx !== undefined) { e.preventDefault(); bs[(nx + bs.length) % bs.length].focus(); return; }
  }
  if (e.key === "Escape" && !$("#veu").hidden) return fechar();
  // Esc no cartão flutuante: primeiro fecha a busca de ornamento / refino / editor selado (se o foco estiver nele); senão fecha o cartão.
  if (e.key === "Escape" && pop && !(e.target.closest?.("#eqpop") && popFixo())) { e.preventDefault(); return fecharPop(true); }
  if (!e.target.closest?.("#modal") && cxKey(e)) return;
  if (e.key === "Escape" && !$("#tip").hidden) return esconderTip(true);
  if (e.key === "Escape" && lnEd && e.target.closest?.(".lnb")) { const { campo, slot, i } = lnEd; lnEd = null; render(); [...document.querySelectorAll(`[data-lncap="${campo}"][data-slot="${slot}"][data-i="${i}"]`)].find(x => x.offsetParent)?.focus(); return; }
  if (e.key === "Escape" && slEd && e.target.closest?.(".sl")) { const s = slEd.slot, i = slEd.i; slEd = null; render(); [...document.querySelectorAll(`[data-slcap="${s}"][data-i="${i}"]`)].find(x => x.offsetParent)?.focus(); return; }
  if (e.key === "Escape" && e.target.closest?.(".gdet")) {   // cartão do item equipado: Esc fecha a busca de ornamento / o atalho de refino
    if (ornAlvo?.onde === "det") { const k = ornAlvo; ornAlvo = null; render(); [...document.querySelectorAll(`.gdet [data-ofu="${k.slot}"][data-i="${k.i}"]`)].find(x => x.offsetParent)?.focus(); return; }
    if (rfEd) { const k = rfEd; rfEd = null; render(); [...document.querySelectorAll(`.gcrf[data-rfopen="${k}"]`)].find(x => x.offsetParent)?.focus(); return; }
  }
  if (e.key === "Escape" && pop) { e.preventDefault(); return fecharPop(true); }
  const v = e.target.closest?.("[data-rfv]"); if (!v) return;
  const s = v.dataset.rfv, k = v.dataset.k; const er = Motor3.estadoRefino(estado.sim, cat).find(x => x.slot === s); if (!er) return;
  const passo = { ArrowUp:1, ArrowRight:1, ArrowDown:-1, ArrowLeft:-1, PageUp:5, PageDown:-5 }[e.key];
  let novo = null; if (passo) novo = (k === "scroll" ? er.scroll : er.nivel) + passo; if (e.key === "Home") novo = 0; if (e.key === "End") novo = k === "scroll" ? Motor3.SCROLL_MAX : Motor3.refMax(s);
  if (novo === null) return; e.preventDefault();
  estado.sim = k === "scroll" ? Motor3.definirRefino(estado.sim, s, er.nivel, novo) : Motor3.definirRefino(estado.sim, s, novo); salvar(); render();
  $(`[data-rfv="${s}"][data-k="${k}"]`)?.focus();
});
aplicarIdiomaFixo();
render();
abrirLinkBuild();
avisoPaginaLimpa();
addEventListener("hashchange", () => abrirLinkBuild());
// Gancho de QA (só com a marca dos roteiros de teste no localStorage): expõe o estado para o checador visual.
try { if (localStorage.getItem("calc9d__qa")) window.__qa = { get cat() { return cat; }, get estado() { return estado; }, salvar, render, Catalogo, Motor3, toast, t, linkDaBuild, statsEmTexto }; } catch {}
