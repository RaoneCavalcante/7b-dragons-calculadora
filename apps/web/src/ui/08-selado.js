// ---------- Sealed Extension ("Unsealed Beads") ----------
// Cápsulas Y/X no detalhe do item equipado; tocar abre o editor da linha (opção, grau, valor). Graus e opções ficam com o nome do jogo (EN).
const SL_GRAU_COR = { lowest:"#9a9ea8", low:"#3ddc84", medium:"#4ea8ff", high:"#c38bff", highest:"#ff9d3c" };
const SL_GRAU_NOME = { lowest:"Lowest", low:"Low", medium:"Medium", high:"High", highest:"Highest" };
let slEd = null, slBusca = "", slUltima = { opt:"yin_pct", grade:"highest", val:7 };
const slCurto = o => ({ "Damage in Critical Hit":"Crit Dmg", "Day Time: EXP":"EXP day", "Night Time: EXP":"EXP night", "Movement Speed":"Move Spd", "Absorb Vital Energy":"Abs VE", "Absorb Life":"Abs Life", "All Attributes":"All Attr", "All Resistance":"All Res", "Item Drop Rate":"Drop", "Gold Drop Rate":"Gold" })[o.en]
  || o.en.replace(/^Maximum /, "Max ").replace(/^Minimum /, "Min ").replace(/Chi Kung/g, "CK").replace(/ Damage$/, " Dmg").replace(/ Resistance$/, " Res").replace(/^Damage: (\w+).*/, "vs $1").replace(/ Rate$/, "").replace(/^Physical /, "Phys ").replace(/ Critical$/, " Crit").replace(/ Vital Energy/, " VE");
const slVal = (o, v) => `${o.unid === "" ? "+" : ""}${fmt(v, 2)}${o.unid}`;
const slLinhaTxt = l => { const o = Motor3.SELADO[l.opt]; return `${l.grade ? `[${SL_GRAU_NOME[l.grade]}] ` : ""}${o.en} ${slVal(o, l.val)}`; };
const slInfo = slot => { const it = cat.item(estado.sim.slots?.[slot]); if (!it || slot === "arma2") return null; const mx = Motor3.seladoMax(estado.sim, cat, slot);
  return { it, mx, conhecido:Number.isInteger(it.sealed_max), lines:estado.sim.sealed?.[slot]?.lines || [], lim:mx ?? Motor3.SELADO_MAX }; };
// Muda a Sealed Extension de um slot e passa pelo mesmo saneamento do motor (opção válida, valor no teto, nº de linhas ≤ máximo).
function slMudar(slot, fn) { estado.sim.sealed ||= {}; const sd = estado.sim.sealed[slot] ||= { lines:[] }; sd.lines ||= []; fn(sd); Motor3.sanearSelado(estado.sim, cat); salvar(); render(); return true; }
function seladoHTML(slot) {
  const s = slInfo(slot); if (!s) return "";
  const { mx, conhecido, lines, lim } = s;
  if (!Motor3.temSelado(slot)) return "";   // tipo sem Sealed Extension (arma, roupas, Deco, Bags): nada aparece
  const mxSel = conhecido ? "" : `<label class="slmx" title="${esc(t("sl.maxDica"))}"><span>${t("sl.max")}</span><select data-slmax="${slot}" data-fk="slmax" aria-label="${esc(t("sl.max") + " — " + t("sl.maxDica"))}"><option value="" ${mx === null ? "selected" : ""}>?</option>${[0, 1, 2, 3, 4, 5, 6].map(n => `<option value="${n}" ${mx === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>`;
  const caps = Array.from({ length:lim }, (_, i) => { const l = lines[i]; const on = !!l && slEd && slEd.slot === slot && slEd.i === i;
    if (!l) return `<button class="slc vz" data-slcap="${slot}" data-i="${i}" aria-label="${esc(t("sl.vazio", { n:i + 1 }))}" title="${esc(t("sl.vazio", { n:i + 1 }))}">+</button>`;
    const o = Motor3.SELADO[l.opt];
    return `<button class="slc ln ${o.cat} ${on ? "on" : ""}" data-slcap="${slot}" data-i="${i}" aria-pressed="${on}" style="--g:${SL_GRAU_COR[l.grade] || "#6f737c"}" aria-label="${esc(t("sl.slotN", { n:i + 1 }) + ": " + slLinhaTxt(l))}">${esc(slLinhaJogo(l))}</button>`; }).join("");
  const ed = slEd && slEd.slot === slot && lines[slEd.i] ? slEditor(slot, slEd.i, lines[slEd.i], lim) : "";
  const cheio = mx !== null && lines.length >= mx;
  return `<div class="sl" aria-label="${esc(t("sl.aria", { y:lines.length, x:mx ?? "?" }))}"><div class="slh"><b>Sealed Extension ${cheio ? "Unavailable" : "Available"}</b><span class="slq">${lines.length}/${mx ?? "?"}</span>${mxSel}</div>
    <div class="slcs">${caps}</div>${ed}</div>`;
}
function slEditor(slot, i, l, lim) {
  const o = Motor3.SELADO[l.opt], q = semAcento(slBusca);
  const ops = Motor3.SELADO_LISTA.map(x => Motor3.SELADO[x[0]]).filter(x => !q || x.id === l.opt || semAcento(x.en + " " + efNome(x.chave)).includes(q));
  const un = x => x.unid === "‰" ? " (‰)" : x.unid === "" ? " (+)" : " (%)";
  const grupos = [["c", "sl.grpC"], ["cn", "sl.grpCn"], ["cb", "sl.grpCb"]].map(([g, k]) => { const xs = ops.filter(x => x.cat === g); return xs.length ? `<optgroup label="${esc(t(k))}">${xs.map(x => `<option value="${x.id}" ${x.id === l.opt ? "selected" : ""}>${esc(x.en + un(x))}</option>`).join("")}</optgroup>` : ""; }).join("");
  const nota = t(o.cat === "cb" ? "sl.notaCb" : o.cat === "cn" ? "sl.notaCn" : "sl.notaC");
  return `<div class="sled" role="group" aria-label="${esc(t("sl.slotN", { n:i + 1 }))}">
    <div class="sledh"><b>${t("sl.slotN", { n:i + 1 })}</b><small class="${o.cat}">${esc(nota)}</small><button class="x sm" data-slact="fechar" aria-label="${t("sl.fechar")}">×</button></div>
    <label class="busca bs"><span aria-hidden="true">⌕</span><input type="search" data-slbusca data-fk="slbusca" value="${esc(slBusca)}" placeholder="${t("sl.buscar")}" aria-label="${t("sl.buscar")}"></label>
    <select class="slsel" data-slopt data-fk="slopt" aria-label="${t("sl.opcao")}">${grupos}</select>
    <div class="slg" role="group" aria-label="${t("sl.grau")}">${Motor3.SELADO_GRAUS.map(g => `<button data-slgrau="${g}" aria-pressed="${l.grade === g}" class="${l.grade === g ? "on" : ""}" style="--g:${SL_GRAU_COR[g]}">${SL_GRAU_NOME[g]}</button>`).join("")}</div>
    <div class="slrow"><label class="slv"><span>${t("sl.valor")}</span><input type="text" inputmode="decimal" autocomplete="off" data-slval data-fk="slval" value="${esc(I18n.fmtCampo(l.val))}" aria-label="${esc(t("sl.valor") + " (" + (o.unid === "‰" ? t("sl.porMil") : o.unid || "+") + ")")}"><em>${o.unid}</em></label>
      <button class="cap ghost sm" data-slact="remover">${t("comum.remover")}</button></div>
    ${lim > 1 ? `<button class="lnk slfill" data-slact="encher">${t("sl.encher")} (${lim}×)</button>` : ""}</div>`;
}
function slClick(tg) {
  const c = tg.closest("[data-slcap]");
  if (c) { const slot = c.dataset.slcap, i = +c.dataset.i, s = slInfo(slot); if (!s) return true;
    if (i >= s.lines.length) { if (s.lines.length >= s.lim) return true; slEd = { slot, i:s.lines.length }; slBusca = ""; return slMudar(slot, sd => sd.lines.push({ ...slUltima })); }
    slEd = slEd && slEd.slot === slot && slEd.i === i ? null : { slot, i }; slBusca = ""; render(); return true; }
  const g = tg.closest("[data-slgrau]");
  if (g && slEd) { const { slot, i } = slEd; return slMudar(slot, sd => { const l = sd.lines[i]; if (l) { l.grade = g.dataset.slgrau; const k = Motor3.SELADO_CONHECIDO[l.opt + "|" + l.grade]; if (k !== undefined) l.val = k; slUltima = { ...l }; } }); }
  const a = tg.closest("[data-slact]")?.dataset.slact;
  if (a && slEd) { const { slot, i } = slEd;
    if (a === "fechar") { slEd = null; render(); return true; }
    if (a === "remover") { slEd = null; return slMudar(slot, sd => sd.lines.splice(i, 1)); }
    if (a === "encher") { const s = slInfo(slot), l = s?.lines[i]; if (!l) return true; slMudar(slot, sd => { sd.lines = Array.from({ length:s.lim }, () => ({ ...l })); }); toast(t("sl.encherFeito", { n:s.lim })); return true; } }
  const ed = tg.closest("[data-sledit]");
  if (ed) { sel = ed.dataset.sledit; slEd = null; esconderTip(true); if (ehCelular()) ui.view = "pers"; salvar(); render(); setTimeout(() => { const el = [...document.querySelectorAll(".sl")].find(x => x.offsetParent); el?.scrollIntoView({ block:"center", behavior:"smooth" }); }, 0); return true; }
  return false;
}
function slChange(el) {
  const d = el.dataset || {};
  if (d.slmax !== undefined) { const slot = d.slmax, v = el.value; slEd = null; return slMudar(slot, sd => { if (v === "") delete sd.max; else sd.max = +v; }); }
  if (!slEd) return false;
  const { slot, i } = slEd;
  if (d.slopt !== undefined) { const v = el.value; return slMudar(slot, sd => { const l = sd.lines[i]; if (l && l.opt !== v && Motor3.SELADO[v]) { l.opt = v; l.val = Motor3.SELADO_CONHECIDO[v + "|" + l.grade] ?? Motor3.SELADO[v].pad; slUltima = { ...l }; } }); }
  if (d.slval !== undefined) { const n = Motor3.lerNumero(el.value), l = estado.sim.sealed?.[slot]?.lines?.[i]; if (!l) return true;
    const o = Motor3.SELADO[l.opt]; if (!Number.isFinite(n) || n < 0) { toast(t("sl.valorInv")); render(); return true; }
    if (n > o.cap) toast(t("sl.valorMax", { nome:o.en, v:slVal(o, o.cap) }));
    return slMudar(slot, sd => { sd.lines[i].val = Math.min(o.cap, n); slUltima = { ...sd.lines[i] }; }); }
  return false;
}
// Bloco da janela: bônus que só valem em combate (somados de beads, itens e conjuntos) + opções seladas que o motor não calcula.
function blocoCombate(A, B) {
  const ca = A.r.combate || {}, cb = B.r.combate || {}, nc = B.r.seladoNaoCalc || {};
  const ks = Motor3.COMBATE_CHAVES.filter(k => ca[k] || cb[k]);
  if (!ks.length && !Object.keys(nc).length) return "";
  const nm = k => efNome(k).replace(/\s*\(.*\)\s*$/, "").replace(/\s*%$/, "");
  return `<div class="cmb pane"><div class="cmbh"><b>${t("cb.titulo")}</b><button class="inf" data-act="cbinfo" aria-label="${esc(t("cb.info"))}" title="${esc(t("cb.infoTxt"))}">i</button></div>
    ${ks.length ? `<div class="cmbl">${ks.map(k => `<span>${esc(nm(k))} <b>+${fmtP(cb[k] || 0)}%</b>${dC(ca[k], cb[k], true)}</span>`).join("")}</div>` : ""}
    ${Object.keys(nc).length ? `<p class="cmbn">${t("cb.naoCalc")} ${Object.entries(nc).map(([k, v]) => `${esc(nm(k))} +${fmtP(v)}%`).join(" · ")}</p>` : ""}</div>`;
}

