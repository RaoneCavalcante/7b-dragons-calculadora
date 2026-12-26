// ---------- Utilidades ----------
async function copiar(txt) { try { await navigator.clipboard.writeText(txt); toast(t("comum.copiado")); } catch { const ta = $("#txt") || $("#ptxt"); if (ta) { ta.value = txt; ta.select(); } toast(t("comum.copieCtrlC")); } }
function reduzir(file) {
  return new Promise(res => { const r = new FileReader(); r.onload = () => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); const s = 96; c.width = c.height = s; const g = c.getContext("2d"); const k = Math.max(s / img.width, s / img.height); g.drawImage(img, (s - img.width * k) / 2, (s - img.height * k) / 2, img.width * k, img.height * k); const d = c.toDataURL("image/webp", 0.85); res(Catalogo.validarThumb(d).ok ? d : null); }; img.onerror = () => res(null); img.src = r.result; }; r.onerror = () => res(null); r.readAsDataURL(file); });
}
function toast(msg, ms) { const t = $("#toast"); t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => t.hidden = true, ms || Math.max(2600, Math.min(6000, String(msg).length * 55))); }

let calcAtual;
// N3: o "change" de um campo dispara no mousedown de outro botão. Se renderizar ali, o botão some antes do click
// e o clique se perde. Com o ponteiro pressionado, o change grava o valor e o render espera o click terminar.
let ptrPress = false, adiarRender = false, renderPendente = false, ptrTimer = 0;
const flushRender = () => { if (renderPendente) { renderPendente = false; render(); } };
for (const ev of ["pointerdown", "mousedown"]) document.addEventListener(ev, () => { ptrPress = true; clearTimeout(ptrTimer); }, true);
for (const ev of ["pointerup", "mouseup", "pointercancel"]) document.addEventListener(ev, () => { clearTimeout(ptrTimer); ptrTimer = setTimeout(() => { ptrPress = false; flushRender(); }, 500); }, true);
document.addEventListener("click", () => { ptrPress = false; clearTimeout(ptrTimer); setTimeout(flushRender, 0); }, true);
function render() {
  if (adiarRender) { renderPendente = true; return; }
  renderPendente = false;
  baseCache = null; baseCache = Motor3.baseComTelaC(BASE_PADRAO, telaC(), cat);
  // Comparação justa: a build atual é calculada no MESMO nível da simulação, para o ▲▼ nunca mostrar diferença só de nível.
  const A = Motor3.calcular({ ...estado.atual, nivel:estado.sim.nivel }, cat, baseCache), B = Motor3.calcular(estado.sim, cat, baseCache);
  calcAtual = { atual:A, sim:B };
  const fa = document.activeElement, fk = fa?.dataset?.fk; let pos = null; try { pos = fa?.selectionStart; } catch {}
  renderJanela(A, B); renderEquip(B, A); renderBau(); renderPop(false);
  if (fk) { const ns = [...document.querySelectorAll(`[data-fk="${fk}"]`)], n = ns.find(x => x.offsetParent) || ns[0]; if (n) { n.focus(); try { if (pos !== null && pos !== undefined) n.setSelectionRange(pos, pos); } catch {} } }
  const n = Catalogo.SLOTS.filter(s => (estado.atual.slots?.[s.id] || "") !== (estado.sim.slots?.[s.id] || "")).length;
  const dif = JSON.stringify(estado.atual) !== JSON.stringify(estado.sim);
  $("#estado").innerHTML = dif ? `<i></i>${t("st.sim")}<span class="ed2"> · ${n ? t("st.trocas", { n }) : t("st.ajustes")}</span>` : `${t("st.igual")}<span class="ed2">${t("st.igual2")}</span>`;
  $("#estado").classList.toggle("on", dif); $("#desfazer").disabled = !dif;
  document.body.dataset.view = ui.view;
  document.querySelectorAll("#nav button").forEach(b => b.classList.toggle("on", b.dataset.view === ui.view));
}

