// ---------- Arrastar e soltar (mouse) ----------
// Segurar um item da bag (ou um slot equipado) e arrastar: o tooltip (#tip) e o cartão (#eqpop) somem na hora e só voltam
// depois de soltar. Soltar num slot compatível equipa ali (substitui); de um slot para outro, move/troca; incompatível → aviso.
// Só mouse/caneta com ponteiro fino: no toque continua o toque normal (sem arrasto acidental).
let arr = null;   // { id, de, x, y, on, ghost, alvo }
const ARR_MIN = 6;
document.addEventListener("dragstart", e => { if (e.target.closest?.("[data-sq], .cell[data-slot]")) e.preventDefault(); });   // nada de arrastar a <img> nativa
document.addEventListener("pointerdown", e => {
  if (e.button !== 0 || e.pointerType === "touch" || !ptrFino.matches) return;
  const sq = e.target.closest?.("[data-sq]"), cell = !sq && e.target.closest?.(".cell[data-slot]");
  const id = sq ? sq.dataset.sq : cell ? estado.sim.slots?.[cell.dataset.slot] : null;
  if (!id || !cat.item(id) || (cell && Catalogo.SLOT[cell.dataset.slot]?.secundaria)) return;
  arr = { id, de:cell ? cell.dataset.slot : null, x:e.clientX, y:e.clientY, on:false, ghost:null, alvo:null, src:sq || cell };
});
function arrInicia() {
  arr.on = true; esconderTip(true); fecharPop(); clearTimeout(popTimer); clearTimeout(popTroca); popSobre = false;
  document.body.classList.add("arrastando"); try { getSelection()?.removeAllRanges(); } catch {}
  const it = cat.item(arr.id), g = document.createElement("div"); g.className = "dragghost"; g.setAttribute("aria-hidden", "true"); g.style.setProperty("--c", corItem(it));
  g.innerHTML = it.thumb ? `<img src="${esc(it.thumb)}" alt="">` : `<span>${esc(SIGLA(it))}</span>`; document.body.appendChild(g); arr.ghost = g;
  arr.src?.classList.add("arrorig");
  document.querySelectorAll(".cell[data-slot]").forEach(c => { if (!Catalogo.SLOT[c.dataset.slot]?.secundaria && cat.slotAceita(c.dataset.slot, it)) c.classList.add("dropok"); });
}
function arrLimpa() {
  if (!arr) return; arr.ghost?.remove(); document.body.classList.remove("arrastando");
  document.querySelectorAll(".dropok, .dropover, .dropno, .arrorig").forEach(c => c.classList.remove("dropok", "dropover", "dropno", "arrorig"));
  arr = null;
}
document.addEventListener("pointermove", e => {
  if (arrSolto && e.target.closest?.(".cell[data-slot]")?.dataset.slot !== arrSolto) arrSolto = null;   // saiu do slot onde soltou
  if (!arr) return;
  if (!arr.on) { if (Math.hypot(e.clientX - arr.x, e.clientY - arr.y) < ARR_MIN) return; arrInicia(); }
  e.preventDefault(); arr.ghost.style.transform = `translate(${e.clientX - 22}px, ${e.clientY - 22}px)`;
  const c = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".cell[data-slot]") || null;
  if (c !== arr.alvo) { arr.alvo?.classList.remove("dropover", "dropno"); arr.alvo = c; if (c) c.classList.add(c.classList.contains("dropok") ? "dropover" : "dropno"); }
  if (!$("#tip").hidden) esconderTip(true); if (pop) fecharPop();
}, { passive:false });
let arrEngole = false, arrSolto = null;   // arrSolto: slot onde acabou de soltar — o cartão de hover não abre ali até o mouse sair dele
document.addEventListener("pointerup", e => {
  if (!arr) return; const a = arr; if (!a.on) { arr = null; return; }
  const c = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".cell[data-slot]");
  arrLimpa(); arrEngole = true; setTimeout(() => { arrEngole = false; }, 0);
  arrSolto = c ? c.dataset.slot : null; if (c) soltarEm(a, c.dataset.slot);
});
document.addEventListener("pointercancel", () => arrLimpa());
addEventListener("blur", () => arrLimpa());
document.addEventListener("click", e => { if (arrEngole) { arrEngole = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);   // o "click" que sobra do arrasto não abre/fecha nada
function soltarEm(a, slot) {
  const it = cat.item(a.id), def = Catalogo.SLOT[slot];
  if (!it || !def || def.secundaria || !cat.slotAceita(slot, it)) return toast(t("tip.naoCabeX", { nome:it?.nome || "?", slot:NOME_SLOT[slot] || slot }));
  if (a.de === slot) return;
  const de = a.de || Motor3.slotsDoItem(cat, it).find(s => s !== slot && estado.sim.slots?.[s] === a.id);   // já equipado noutro slot → move (sem duplicar)
  if (de) { const r = Motor3.moverSlot(estado.sim, cat, de, slot); if (!r.ok) return toast(t("tip.naoCabeX", { nome:it.nome, slot:NOME_SLOT[slot] || slot }));
    estado.sim = r.build; sel = null; salvar(); render(); return toast(t(r.troca ? "tip.trocados" : "tip.movido", { a:NOME_SLOT[de] || de, b:NOME_SLOT[slot] || slot })); }
  equiparItem(a.id, slot);
}
document.addEventListener("mouseover", e => { if (!ptrFino.matches || pin || arr?.on) return; const sq = e.target.closest?.("[data-sq],[data-ornq]"); if (sq) mostrarTip(sq.dataset.sq ?? "o:" + sq.dataset.ornq, false, sq); else if (!e.target.closest?.("#tip")) esconderTip(); });
document.addEventListener("focusin", e => { const sq = e.target.closest?.("[data-sq],[data-ornq]"); if (sq && !pin && !arr?.on) mostrarTip(sq.dataset.sq ?? "o:" + sq.dataset.ornq, false, sq); });
addEventListener("scroll", e => { if (!pin && !e.target.closest?.("#tip")) esconderTip();
  if (pop && !e.target.closest?.("#eqpop")) { if (pop.modo === "hover" && !popFixo()) fecharPop(); else posPop(); } }, { passive:true, capture:true });
