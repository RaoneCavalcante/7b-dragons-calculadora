// ---------- Cartão flutuante do item equipado (igual ao tooltip do jogo) ----------
// Passar o mouse (PC) ou tocar/clicar num slot equipado abre o mesmo cartão do tooltip da bag ao lado do slot.
// Modos: hover (fecha ao tirar o mouse) · click (idem, e o 2º clique fecha) · toque (só fecha no ×, Esc ou toque fora)
// · teclado/foco (Enter no slot leva o foco para dentro; Esc fecha e devolve o foco).
// Fixo: com a busca de ornamento, o atalho de refino ou o editor da Sealed Extension abertos, só fecha ao terminar,
// no ×, no Esc ou com clique fora.
let pop = null, popSobre = false, popTimer = 0, popSemFoco = false, popAlvo = null, popTroca = 0;
const popFixo = () => !!pop && ((ornAlvo?.onde === "det" && ornAlvo.slot === pop.slot) || rfEd === pop.slot || (!!slEd && slEd.slot === pop.slot) || (!!lnEd && lnEd.slot === pop.slot));
const popCelula = s => [...document.querySelectorAll(`.cell[data-slot="${s}"]`)].find(x => x.offsetParent);
function popHTML(slot) {
  const it = cat.item(estado.sim.slots?.[slot]); if (!it) return "";
  return `${cartaoItem(it, { slotEq:slot, edita:true, fechar:"popx" })}
    <div class="gcb"><label class="cap ghost sm file">${t("det.miniatura")}<input type="file" accept="image/*" data-thumb="${it.id}"></label><button class="cap ghost sm" data-tirar="${slot}">${t("comum.desequipar")}</button>${it._pacote === "custom" ? `<button class="cap ghost sm" data-edit="${esc(it.id)}">${t("comum.editar")}</button>` : ""}</div>`;
}
function abrirPop(slot, modo) { clearTimeout(popTimer); if (pop && pop.slot !== slot) { slEd = null; lnEd = null; rfEd = null; if (ornAlvo?.onde === "det") ornAlvo = null; } pop = { slot, modo }; renderPop(true); }
function fecharPop(foco) {
  clearTimeout(popTimer); clearTimeout(popTroca); popAlvo = null; if (!pop) return; const s = pop.slot;
  if (ornAlvo?.onde === "det") ornAlvo = null; if (rfEd === s) rfEd = null; if (slEd?.slot === s) slEd = null; if (lnEd?.slot === s) lnEd = null;
  pop = null; popSobre = false;
  const el = $("#eqpop"); if (el) { el.hidden = true; el.innerHTML = ""; }
  document.querySelectorAll(".cell.popon").forEach(c => c.classList.remove("popon"));
  if (foco) { popSemFoco = true; try { popCelula(s)?.focus(); } finally { popSemFoco = false; } }   // devolve o foco sem reabrir
}
// Fecha depois de um instante (dá tempo de levar o mouse do slot até o cartão).
// Com a janela de escolher arquivo (Thumbnail) aberta, o mouse "sai" da página: não fecha, senão o campo some antes do arquivo chegar.
const popEscolhendoArquivo = () => !document.hasFocus() && !!document.activeElement?.closest?.("#eqpop") && document.activeElement.type === "file";
function agendarFecharPop() { clearTimeout(popTimer); popTimer = setTimeout(() => { if (popEscolhendoArquivo()) return agendarFecharPop(); if (pop && !popSobre && !popFixo() && (pop.modo === "hover" || pop.modo === "click")) fecharPop(); }, 220); }
function posPop() {
  const el = $("#eqpop"); if (!el || !pop) return; const cell = popCelula(pop.slot);
  if (ehCelular() || !cell) { el.classList.add("sheet"); el.style.left = el.style.top = ""; return; }
  el.classList.remove("sheet");
  // Ao lado da grade de equipamento (não em cima dos outros slots): à direita dela; sem espaço, à esquerda.
  const r = cell.getBoundingClientRect(), g = (cell.closest(".eqg") || cell).getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight;
  let x = g.right + 8; if (x + w > innerWidth - 8) x = g.left - w - 8; if (x < 8) x = Math.max(8, Math.min(innerWidth - w - 8, r.left));
  const y = Math.max(8, Math.min(r.top - 4, innerHeight - h - 8));
  el.style.left = Math.round(x) + "px"; el.style.top = Math.round(y) + "px";
}
function renderPop(novo) {
  const el = $("#eqpop"); if (!el) return;
  const it = pop && cat.item(estado.sim.slots?.[pop.slot]);
  if (!it) { if (pop) fecharPop(); return; }
  const st = el.scrollTop; el.innerHTML = popHTML(pop.slot); el.hidden = false;
  const fixo = popFixo();
  el.className = `gdet eqpop m-${pop.modo}${fixo ? " fixo" : ""}`;
  el.setAttribute("aria-label", NOME_SLOT[pop.slot] + ": " + it.nome);
  document.querySelectorAll(".cell.popon").forEach(c => c.classList.remove("popon")); popCelula(pop.slot)?.classList.add("popon");
  posPop(); if (!novo) el.scrollTop = st;
  // Terminou a inclusão de ornamentos / fechou o refino com o mouse fora: fecha como um tooltip.
  if (!fixo && ptrFino.matches && !popSobre && (pop.modo === "hover" || pop.modo === "click")) agendarFecharPop();
}

