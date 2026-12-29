// ---------- Painel "Chi & Elixirs" (abas Nível e Chi / Elixirs / Tela C) ----------
// O padrão faz o trabalho; o jogador só marca as exceções. Os máximos do básico são fixos (constante do jogo, soma +55).
const ELIXIR_MAX = Motor3.ELIXIR_MAX, ELIX_PREMIUM_MAX = Motor3.PREMIUM_MAX, ELIX_PREMIUM_VISTOS = [150, 300, 400, 500];
const NIVEIS_MEDIDOS = [0, 1, 2, 252];
let cxSel = null, cxPend = null, cxMenu = null, cxZerar = null, cxMsg = null;
const cxAba = () => { const a = LS.get("elxAba", null); if (["base", "elx", "telac"].includes(a)) return a; const c = estado.sim.chi || {}; return ATRIBUTOS.every(k => (+c[k] || 8) <= 8) ? "base" : "elx"; };
const cxModo = () => LS.get("elxModo", "nivel") === "total" ? "total" : "nivel";
const ehPrem = (a, i) => !!estado.sim.elixirP?.[a]?.[i];
const elxV = (a, i) => +(estado.sim.elixir?.[a]?.[i] ?? 0) || 0;
const somaElx = a => (estado.sim.elixir?.[a] || []).reduce((x, y) => x + (+y || 0), 0);
const sinal = n => (n > 0 ? "+" : n < 0 ? "−" : "") + fmt(Math.abs(n));
const nivelOk = () => LS.get("nivelOk", false) === true;
const nivelEstimado = n => !NIVEIS_MEDIDOS.includes(+n);
function garantirElx(a) {
  estado.sim.elixir ||= {}; estado.sim.elixirP ||= {};
  estado.sim.elixir[a] = Array.from({ length:10 }, (_, i) => +(estado.sim.elixir[a]?.[i] ?? 0) || 0);
  estado.sim.elixirP[a] = Array.from({ length:10 }, (_, i) => !!estado.sim.elixirP[a]?.[i]);
}
function anuncia(t) { const el = $("#live"); if (el) el.textContent = t; }
function cxClasse(a, i) { const v = elxV(a, i); if (ehPrem(a, i)) return "prem"; if (v < 0) return "neg"; if (v === 0) return "zero"; if (v >= ELIXIR_MAX[i]) return "max"; return "low"; }
function cxResumo(a) {
  let f = 0, pr = 0, bx = 0, z = 0;
  for (let i = 0; i < 10; i++) { const c = cxClasse(a, i); if (c === "prem") pr++; else if (c === "neg") f++; else if (c === "zero") z++; else if (c === "low") bx++; }
  if (z === 10) return t("cx.r.vazio"); if (!f && !pr && !bx && !z) return t("cx.r.tudoMax");
  const p = []; if (f) p.push(t("cx.r.falhas", { n:f })); if (pr) p.push(t("cx.r.premium", { n:pr })); if (bx) p.push(t("cx.r.abaixo", { n:bx })); if (z) p.push(t("cx.r.vazios", { n:z }));
  return p.join(" · ");
}
// Campo numérico de texto: a rodinha do mouse nunca muda o valor; aceita "141.590".
const campo = (attrs, val, extra = "") => `<input type="text" inputmode="numeric" autocomplete="off" spellcheck="false" ${attrs} value="${esc(val)}" ${extra}>`;
function cxChip(a, i) {
  const v = elxV(a, i), c = cxClasse(a, i), s = cxSel && cxSel.a === a && cxSel.i === i, p = c === "prem";
  const lab = t("cx.chipLab", { a, n:i + 1, v:(p ? "premium " : "") + (sinal(v) || "0") }) + (c === "max" ? t("cx.chip.max") : c === "neg" ? t("cx.chip.neg") : c === "zero" ? t("cx.chip.zero") : "");
  const foco = cxSel ? s : (i === 0);
  return `<button class="cxc ${c}${s ? " sel" : ""}" data-cxchip="1" data-a="${a}" data-i="${i}" data-fk="chip-${a}-${i}" tabindex="${foco ? 0 : -1}" aria-label="${lab}" aria-expanded="${s}"><span class="lv">${p ? "P" : "L" + (i + 1)}</span><span class="v">${v === 0 ? "0" : sinal(v)}</span></button>`;
}
function cxEditor(a, i) {
  const v = elxV(a, i), pr = ehPrem(a, i), mx = ELIXIR_MAX[i];
  const corpo = pr
    ? `<div class="cxl"><div class="cxpills" role="group" aria-label="${t("cx.vistos")}">${ELIX_PREMIUM_VISTOS.map(p => `<button class="cxp" data-cxset="${p}" data-fk="cxset-${p}" aria-pressed="${v === p}">+${p}</button>`).join("")}</div>
        <div class="cxl2"><span class="mu">${t("cx.outro")}</span>${stepCx(v, 10, t("cx.rotPrem"))}</div></div>`
    : `<div class="cxl"><button class="cxp gold" data-cxset="${mx}" data-fk="cxset-max" aria-pressed="${v === mx}">${t("cx.maximo", { mx })}</button>${stepCx(v, 1, t("cx.rotBas", { mx }))}<button class="cxp" data-cxset="0" data-fk="cxset-0" aria-pressed="${v === 0}">${t("cx.naoUsei")}</button></div>
       <p class="cxdica">${t("cx.falhou")}</p>`;
  const pend = cxPend && cxPend.a === a && cxPend.i === i
    ? `<div class="cxm" role="alert"><span>${t("cx.pend", { v:fmt(cxPend.v), mx })}</span><span class="sp"></span><button class="cxp ac" data-cxpend="p" data-fk="cxpend-p">${t("cx.ehPrem")}</button><button class="cxp gold" data-cxpend="b" data-fk="cxpend-b">${t("cx.usar", { mx })}</button></div>` : "";
  return `<div class="cxe" id="cxeditor">
    <div class="cxeh"><b>${t("cx.edTit", { a, n:i + 1 })}</b><small>${pr ? t("cx.faixaPrem") : t("cx.faixaBas", { mx })}</small><span class="sp"></span>
      <div class="cxseg" role="group" aria-label="${t("cx.tipo")}"><button data-cxtipo="b" data-fk="cxtipo-b" aria-pressed="${!pr}">${t("cx.basico")}</button><button data-cxtipo="p" data-fk="cxtipo-p" aria-pressed="${pr}">${t("cx.premium")}</button></div></div>
    ${corpo}${pend}${cxMsg ? `<div class="cxm err" role="alert">${esc(cxMsg)}</div>` : ""}
    <div class="cxef"><span class="cxkbd">${t("cx.teclado")}</span><span class="sp"></span><button class="cap sm" data-cxfechar="1" data-fk="cxfechar">${t("comum.pronto")}</button></div>
  </div>`;
}
const stepCx = (v, passo, rot) => `<div class="cxs" role="group" aria-label="${rot}"><button data-cxstep="${-passo}" data-fk="cxstep-m" aria-label="${t("comum.menosN", { n:passo })}">−</button>${campo(`data-cxedv="1" data-fk="cxedv" aria-label="${rot}"`, v < 0 ? "−" + Math.abs(v) : v)}<button data-cxstep="${passo}" data-fk="cxstep-p" aria-label="${t("comum.maisN", { n:passo })}">+</button></div>`;
function cxLinha(a) {
  const tt = somaElx(a), r = cxResumo(a), ed = cxSel && cxSel.a === a, vazio = r === t("cx.r.vazio");
  const acoes = cxMenu === a
    ? `<div class="cxmenu"><button class="cap ghost sm" data-cxrowmax="${a}" data-fk="cxrowmax-${a}">${t("cx.tudoMaxC")}</button><button class="cap ghost sm ${cxZerar === a ? "warn" : ""}" data-cxrowzero="${a}" data-fk="cxrowzero-${a}">${cxZerar === a ? t("cx.confZerar", { a }) : t("cx.zerar")}</button><button class="cap ghost sm" data-cxmenu="${a}" data-fk="cxmenuf-${a}">${t("comum.cancelar")}</button></div>` : "";
  return `<div class="cxr${ed ? " ed" : ""}" data-row="${a}">
    <div class="cxrt">
      <div class="cxn"><b>${a}</b><span class="tot${tt === 0 ? " zero" : ""}">${tt === 0 ? "0" : sinal(tt)}</span><small>${r}</small></div>
      <div class="cxchips" role="toolbar" aria-label="${t("cx.elixDe", { a })}">${ELIXIR_MAX.map((_, i) => cxChip(a, i)).join("")}</div>
      <div class="cxq">${vazio ? `<button class="cap ghost sm" data-cxrowmax="${a}" data-fk="cxrowmax0-${a}">${t("cx.tudoMaxC")}</button>` : `<button class="cxmore" data-cxmenu="${a}" data-fk="cxmenu-${a}" aria-label="${t("cx.maisAcoes", { a })}" aria-expanded="${cxMenu === a}" title="${t("cx.maisTitle")}">⋯</button>`}</div>
    </div>${acoes}${ed ? cxEditor(cxSel.a, cxSel.i) : ""}
  </div>`;
}
// "Só o total" acima de +55: o básico não chega lá, então o total montou um premium. Avisa na linha (N4), sem esconder.
function cxAvisoTotal(a) {
  const ps = (estado.sim.elixirP?.[a] || []).map((p, i) => p ? t("cx.lPrem", { n:i + 1, v:fmt(elxV(a, i)) }) : null).filter(Boolean);
  if (!ps.length) return "";
  const raro = (estado.sim.elixirP[a] || []).some((p, i) => p && elxV(a, i) < 150);
  return `<p class="cxavt" role="note">${t("cx.acima55", { lista:ps.join(", ") })}${raro ? t("cx.raro") : ""}</p>`;
}
function cxAbaElx() {
  const modo = cxModo();
  const bar = `<div class="cxbar"><div class="cxseg" role="group" aria-label="${t("cx.comoPreencher")}"><button data-cxmodo="nivel" data-fk="cxmodo-n" aria-pressed="${modo === "nivel"}">${t("cx.porNivel")}</button><button data-cxmodo="total" data-fk="cxmodo-t" aria-pressed="${modo === "total"}">${t("cx.soTotal")}</button></div><span class="sp"></span><button class="cap ghost sm" data-cxallmax="1" data-fk="cxallmax">${t("cx.tudoNoMax")}</button></div>`;
  if (modo === "total") return bar + `<p class="hint">${t("cx.hintTotal")}</p>
    <div class="cxrows">${ATRIBUTOS.map(a => `<div class="cxr"><div class="cxtr"><div class="cxn"><b>${a}</b><small>${cxResumo(a)}</small></div><div class="cxs lg" role="group" aria-label="${t("cx.totalDe", { a })}"><button data-cxtstep="${a}" data-d="-1" data-fk="cxt-m-${a}" aria-label="${t("cx.menos1em", { a })}">−</button>${campo(`data-cxtotal="${a}" data-fk="cxtotal-${a}" aria-label="${t("cx.totalElx", { a, max:fmt(5000) })}"`, somaElx(a) < 0 ? "−" + fmt(-somaElx(a)) : fmt(somaElx(a)))}<button data-cxtstep="${a}" data-d="1" data-fk="cxt-p-${a}" aria-label="${t("cx.mais1em", { a })}">+</button></div></div>${cxAvisoTotal(a)}</div>`).join("")}</div>`;
  return bar + `<div class="cxrows">${ATRIBUTOS.map(cxLinha).join("")}</div>
    <div class="cxleg" aria-hidden="true"><span><i class="max"></i>${t("cx.leg.max")}</span><span><i class="low"></i>${t("cx.leg.low")}</span><span><i class="neg"></i>${t("cx.leg.neg")}</span><span><i class="prem"></i>${t("cx.leg.prem")}</span><span><i class="zero"></i>${t("cx.leg.zero")}</span></div>
    <p class="hint">${t("cx.hintMax", { lista:ELIXIR_MAX.map((m, i) => `L${i + 1} +${m}`).join(" · ") })}</p>`;
}
function cxConv(n) { const c = Motor3.convPara(n), f = x => fmt(Math.round(x * 100) / 100, 2); return `${t("cx.conv", { n:fmt(n) })} Life ${f(c.LifeCon)}/Con · Vital ${f(c.VitalEss)}/Ess · CK Dmg ${f(c.CKWis)}/Wis · Atk Rate ${f(c.ARDex)}/Dex · CK Atk Rate ${f(c.CKARDex)}/Dex · Dodge ${f(c.DodgeDex)}/Dex · CK Dodge ${f(c.CKDodgeDex)}/Dex`; }
function cxAbaBase() {
  const n = +(estado.sim.nivel ?? 0), chi = estado.sim.chi || ZERO5(), tot = ATRIBUTOS.reduce((x, k) => x + (+chi[k] || 8), 0);
  const est = nivelEstimado(n);
  return `<div class="cxk"><h4>${t("cx.nivelPers")} <span class="cxb ${est ? "warn" : "ok"}" title="${t(est ? "cx.estTitle" : "cx.medTitle")}">${t(est ? "win.estimado" : "cx.medido")}</span></h4>
      ${nivelOk() ? "" : `<div class="cxm err" role="alert"><span>${t("cx.informe")}</span><span class="sp"></span><button class="cxp" data-cxnivelok="1" data-fk="cxnivelok">${t("cx.nivelEh", { n })}</button></div>`}
      <div class="cxlvl"><div class="cxs lg" role="group" aria-label="${t("cx.nivel")}"><button data-cxnstep="-1" data-fk="cxn-m" aria-label="${t("cx.menos1nivel")}">−</button>${campo(`data-nivel="1" data-fk="nivel" aria-label="${t("cx.nivelAria")}"`, n)}<button data-cxnstep="1" data-fk="cxn-p" aria-label="${t("cx.mais1nivel")}">+</button></div><p class="cxconv">${cxConv(n)}</p></div>
      <p class="hint">${t("cx.hintNivel")}</p></div>
    <div class="cxk"><h4>${t("cx.chiPts")} <span class="cxb ${tot > 40 ? "ok" : "warn"}">${t(tot > 40 ? "cx.preenchido" : "cx.noMin")}</span></h4>
      <p class="hint">${t("cx.hintChi")}</p>
      <div class="cxg5">${ATRIBUTOS.map(k => `<label class="cxlab"><span>${k}</span>${campo(`data-chi="${k}" data-fk="chi-${k}" aria-label="${t("cx.chiEm", { k })}"`, fmt(+chi[k] || 8))}</label>`).join("")}</div>
      <div class="cxcola"><input type="text" id="colachi" data-fk="colachi" autocomplete="off" placeholder="${t("cx.colar5")}" aria-label="${t("cx.colar5aria")}"><button class="cap ghost sm" data-cxcola="chi" data-fk="cxcola-chi">${t("comum.aplicar")}</button></div>
      ${(() => { const lim = Motor3.chiTotalNivel(n), sobra = lim - tot; return sobra < 0
        ? `<div class="cxm err" role="alert"><span>${t("cx.chiAcima", { n, tot:fmt(tot), lim:fmt(lim), mais:fmt(-sobra) })}</span></div>`
        : `<p class="hint">${t("cx.chiPontos", { n, lim:fmt(lim), tot:fmt(tot), resto:sobra ? t("cx.sobram", { n:fmt(sobra) }) : t("cx.todos") })}</p>`; })()}
      <p class="hint">${t("cx.soma", { tot:fmt(tot), dist:fmt(tot - 40) })}</p></div>`;
}
function cxAbaTelaC() {
  const tc = telaC(), v = tc?.valores || {}, nV = Object.keys(v).length;
  const st = nV === 0 ? ["", t("tc.naoUsada")] : nV === 9 ? ["ok", t("tc.completa")] : ["warn", t("tc.nDe9", { n:nV })];
  let fotoTxt = "", avisos = "";
  if (tc && tc.foto) {
    const f = tc.foto, fChi = ATRIBUTOS.reduce((x, k) => x + f.chi[k], 0), fEl = ATRIBUTOS.reduce((x, k) => x + f.elixir[k].reduce((p, q) => p + q, 0), 0);
    const atual = Motor3.fotoDe(estado.sim), aChi = ATRIBUTOS.reduce((x, k) => x + atual.chi[k], 0), aEl = ATRIBUTOS.reduce((x, k) => x + atual.elixir[k].reduce((p, q) => p + q, 0), 0);
    fotoTxt = `<p class="cxfoto">${t("tc.copiada", { n:f.nivel, chi:fmt(fChi), el:sinal(fEl) || "0" })}${tc.quando ? ` · ${esc(tc.quando)}` : ""}</p>`;
    if (f.nivel !== +(estado.sim.nivel ?? 0)) avisos += `<div class="cxm err" role="alert">${t("tc.nivelMudou", { f:f.nivel, n:+(estado.sim.nivel ?? 0) })}</div>`;
    const mudou = JSON.stringify({ c:f.chi, e:f.elixir, p:f.elixirP }) !== JSON.stringify({ c:atual.chi, e:atual.elixir, p:atual.elixirP });
    if (mudou) avisos += `<div class="cxm"><span>${t("tc.pontosMudaram", { chi:fmt(aChi), el:sinal(aEl) || "0" })}</span><span class="sp"></span><button class="cxp" data-cxtcfoto="1" data-fk="cxtcfoto">${t("tc.usarAgora")}</button></div>`;
    if (fChi <= 40 && fEl === 0 && mudou) avisos += `<p class="hint">${t("tc.dica")}</p>`;
  }
  return `<div class="cxk"><h4>${t("tc.calibrar")} <span class="cxb ${st[0]}">${st[1]}</span></h4>
      <p class="hint">${t("tc.hint")}</p>
      ${fotoTxt}${avisos}
      <div class="cxg3">${PELADO.map(([k, nm]) => `<label class="cxlab"><span>${nm}</span>${campo(`data-pel="${k}" data-fk="pel-${k}" placeholder="—" aria-label="${t("tc.semEq", { nm })}"`, v[k] === undefined ? "" : fmt(v[k]))}</label>`).join("")}</div>
      <div class="cxcola"><input type="text" id="colapel" data-fk="colapel" autocomplete="off" placeholder="${t("tc.colar9")}" aria-label="${t("tc.colar9aria")}"><button class="cap ghost sm" data-cxcola="tc" data-fk="cxcola-tc">${t("comum.aplicar")}</button></div>
      ${nV ? `<div class="cxacts"><button class="cap ghost sm" data-cxtclimpa="1" data-fk="cxtclimpa">${t(cxZerar === "tc" ? "tc.confLimpar" : "tc.limpar")}</button></div>` : ""}</div>`;
}
function painelElx(B) {
  const aba = cxAba();
  const tabs = [["base", t("cx.tab.base")], ["elx", t("cx.tab.elx")], ["telac", t("cx.tab.telac")]];
  const corpo = `<div class="cx"><div class="cxtabs" role="tablist" aria-label="${t("cx.tabsAria")}">${tabs.map(([id, nm]) => `<button role="tab" id="cxtab-${id}" data-cxtab="${id}" data-fk="cxtab-${id}" aria-selected="${aba === id}" aria-controls="cxpane">${nm}${id === "telac" ? `<span class="bdg">${t("cx.opcional")}</span>` : ""}${id === "base" && !nivelOk() ? `<i class="dot" aria-label="${t("cx.faltaNivel")}"></i>` : ""}</button>`).join("")}</div>
    <div id="cxpane" role="tabpanel" aria-labelledby="cxtab-${aba}">${aba === "elx" ? cxAbaElx() : aba === "base" ? cxAbaBase() : cxAbaTelaC()}</div></div>`;
  return { corpo };
}
// ----- ações do painel -----
function cxAplicar(a, i, v) {
  const pr = ehPrem(a, i), mx = ELIXIR_MAX[i]; cxMsg = null; cxPend = null;
  v = Math.round(v); if (!Number.isFinite(v)) return;
  if (!pr && v > mx) {
    if (v <= ELIX_PREMIUM_MAX) { cxPend = { a, i, v }; render(); return; }
    v = mx; cxMsg = t("cx.msg.maxBas", { n:i + 1, mx });
  }
  if (pr && v > ELIX_PREMIUM_MAX) { v = ELIX_PREMIUM_MAX; cxMsg = t("cx.msg.maxPrem"); }
  if (pr && v < 1) { v = 1; cxMsg = t("cx.msg.faixaPrem"); }
  if (!pr && v < Motor3.ELIXIR_MIN) { v = Motor3.ELIXIR_MIN; cxMsg = t("cx.msg.min"); }
  garantirElx(a); estado.sim.elixir[a][i] = v; salvar(); render();
  anuncia(t("cx.anunc", { a, n:i + 1, v:sinal(v) || "0", tot:sinal(somaElx(a)) || "0" }));
}
function cxTipo(a, i, prem) {
  garantirElx(a); const v = estado.sim.elixir[a][i]; estado.sim.elixirP[a][i] = prem; cxPend = null; cxMsg = null;
  if (prem && v <= ELIXIR_MAX[i]) estado.sim.elixir[a][i] = ELIX_PREMIUM_MAX;
  if (!prem && v > ELIXIR_MAX[i]) estado.sim.elixir[a][i] = ELIXIR_MAX[i];
  salvar(); render(); anuncia(t("cx.anuncTipo", { a, n:i + 1, tipo:prem ? "premium" : t("cx.basico").toLowerCase(), v:sinal(estado.sim.elixir[a][i]) || "0" }));
}
// Números colados: "128 64 8 96 152", "128,64,8", "141.590" (ponto = milhar). Vírgula separa.
// Em inglês a vírgula também é milhar ("141,590"), então lá os números são separados por espaço; "1.234" vale nos dois.
const numerosColados = s => { const re = I18n.lang() === "en" ? /-?\d{1,3}(?:[.,]\d{3})+(?!\d)|-?\d+/g : /-?\d{1,3}(?:\.\d{3})+(?!\d)|-?\d+/g;
  return (String(s || "").replace(/[\u2212\u2013]/g, "-").match(re) || []).map(x => Motor3.lerInt(x)); };
function cxClick(alvo) {
  const el = alvo.closest("[data-cxtab],[data-cxchip],[data-cxtipo],[data-cxset],[data-cxstep],[data-cxfechar],[data-cxpend],[data-cxrowmax],[data-cxrowzero],[data-cxmenu],[data-cxallmax],[data-cxmodo],[data-cxtstep],[data-cxnstep],[data-cxnivelok],[data-cxcola],[data-cxtcfoto],[data-cxtclimpa]");
  if (!el) return false;
  const d = el.dataset;
  if (d.cxtab) { LS.set("elxAba", d.cxtab); cxSel = cxPend = cxMenu = cxZerar = cxMsg = null; render(); return true; }
  if (d.cxchip) { const a = d.a, i = +d.i; cxSel = cxSel && cxSel.a === a && cxSel.i === i ? null : { a, i }; cxPend = cxMsg = null; cxMenu = null; render(); return true; }
  if (d.cxfechar) { const s = cxSel; cxSel = cxPend = cxMsg = null; render(); if (s) $(`[data-fk="chip-${s.a}-${s.i}"]`)?.focus(); return true; }
  if (d.cxtipo && cxSel) { cxTipo(cxSel.a, cxSel.i, d.cxtipo === "p"); return true; }
  if (d.cxset !== undefined && cxSel) { cxAplicar(cxSel.a, cxSel.i, +d.cxset); return true; }
  if (d.cxstep && cxSel) { cxAplicar(cxSel.a, cxSel.i, elxV(cxSel.a, cxSel.i) + (+d.cxstep)); return true; }
  if (d.cxpend && cxPend) { const { a, i, v } = cxPend; cxPend = null; garantirElx(a); if (d.cxpend === "p") { estado.sim.elixirP[a][i] = true; estado.sim.elixir[a][i] = v; } else estado.sim.elixir[a][i] = ELIXIR_MAX[i]; salvar(); render(); return true; }
  if (d.cxmenu) { cxMenu = cxMenu === d.cxmenu ? null : d.cxmenu; cxZerar = null; render(); if (!cxMenu) $(`[data-fk="cxmenu-${d.cxmenu}"]`)?.focus(); else $(`[data-fk="cxrowmax-${d.cxmenu}"]`)?.focus(); return true; }
  if (d.cxrowmax) { const a = d.cxrowmax; garantirElx(a); let pr = 0; estado.sim.elixir[a] = estado.sim.elixir[a].map((v, i) => ehPrem(a, i) ? (pr++, v) : ELIXIR_MAX[i]); cxMenu = null; salvar(); render(); $(`[data-fk="cxmenu-${a}"]`)?.focus(); toast(t(pr ? "cx.t.rowMaxPrem" : "cx.t.rowMax", { a })); return true; }
  if (d.cxrowzero) { const a = d.cxrowzero; if (cxZerar !== a) { cxZerar = a; render(); return true; } garantirElx(a); estado.sim.elixir[a] = Array(10).fill(0); estado.sim.elixirP[a] = Array(10).fill(false); if (cxSel?.a === a) cxSel = null; cxMenu = cxZerar = null; salvar(); render(); toast(t("cx.t.zerado", { a })); return true; }
  if (d.cxallmax) { ATRIBUTOS.forEach(a => { garantirElx(a); estado.sim.elixir[a] = estado.sim.elixir[a].map((v, i) => ehPrem(a, i) ? v : ELIXIR_MAX[i]); }); cxPend = cxMsg = null; salvar(); render(); toast(t("cx.t.allMax")); return true; }
  if (d.cxmodo) { const antes = cxModo(); LS.set("elxModo", d.cxmodo); cxSel = cxPend = cxMenu = null; render(); if (antes === "total" && d.cxmodo === "nivel") toast(t("cx.t.montados")); return true; }
  if (d.cxtstep) { cxTotal(d.cxtstep, somaElx(d.cxtstep) + (+d.d)); return true; }
  if (d.cxnstep) { definirNivel(+(estado.sim.nivel ?? 0) + (+d.cxnstep)); return true; }
  if (d.cxnivelok) { LS.set("nivelOk", true); render(); toast(t("cx.t.nivelOk", { n:+(estado.sim.nivel ?? 0) })); return true; }
  if (d.cxcola === "chi") {
    const n = numerosColados($("#colachi")?.value);
    if (n.length !== 5) { toast(t("cx.t.achei5", { n:n.length })); return true; }
    { const lim = Motor3.chiTotalNivel(estado.sim.nivel ?? 0), s = n.reduce((x, v) => x + Math.max(Motor3.CHI_MIN, v), 0);
      if (s > lim) { toast(t("cx.t.soma5", { s:fmt(s), n:estado.sim.nivel ?? 0, lim:fmt(lim) })); return true; } }
    estado.sim.chi = {}; ATRIBUTOS.forEach((a, i) => estado.sim.chi[a] = Math.max(Motor3.CHI_MIN, Math.min(Motor3.CHI_MAX, n[i])));
    salvar(); render(); toast(t(n.some(x => x < 8) ? "cx.t.chi8" : "cx.t.chi")); return true;
  }
  if (d.cxcola === "tc") {
    const n = numerosColados($("#colapel")?.value);
    if (n.length !== 9 && n.length !== PELADO.length) { toast(t("cx.t.achei9", { n:n.length })); return true; }   // 9 (Life…CK Dodge) ou os 11 (+ Crit Rate e Crit Damage)
    if (n.some(x => x < 0)) { toast(t("cx.t.tcNeg")); return true; }
    if (n.some(x => x > Motor3.TELAC_MAX)) { toast(t("cx.t.tcAlto", { max:fmt(Motor3.TELAC_MAX) })); return true; }
    const tc = telaC() || { valores:{}, foto:null }; PELADO.slice(0, n.length).forEach(([k], i) => tc.valores[k] = n[i]); tc.foto = null; gravarTelaC(tc, true); render(); toast(t("cx.t.tcAplicada")); return true;   // colar os 9 = cópia nova da tela: a foto passa a ser a de agora (QA final)
  }
  if (d.cxtcfoto) { const tc = telaC(); if (tc) { tc.foto = Motor3.fotoDe(estado.sim); tc.quando = hoje(); gravarTelaC(tc); render(); toast(t("cx.t.tcAgora")); } return true; }
  if (d.cxtclimpa) { if (cxZerar !== "tc") { cxZerar = "tc"; render(); return true; } cxZerar = null; LS.set("telac", null); render(); toast(t("cx.t.tcLimpa")); return true; }
  return false;
}
function cxTotal(a, T) {
  const r = Motor3.distribuirTotal(T); garantirElx(a); estado.sim.elixir[a] = r.elixir; estado.sim.elixirP[a] = r.elixirP;
  if (r.total !== Math.round(T)) toast(t("cx.t.totalFaixa", { min:fmt(Motor3.TOTAL_MIN), max:fmt(Motor3.TOTAL_MAX), v:sinal(r.total) }));
  salvar(); render();
}
function definirNivel(n, aviso) {
  const v = Math.max(0, Math.min(Motor3.NIVEL_MAX, Math.round(n)));
  if (aviso && v !== Math.round(n)) toast(t("cx.t.nivelFaixa", { max:Motor3.NIVEL_MAX, v }));
  estado.sim.nivel = v; LS.set("nivelOk", true); salvar(); render();
  { const tot = ATRIBUTOS.reduce((x, k) => x + (+(estado.sim.chi || {})[k] || 8), 0), lim = Motor3.chiTotalNivel(v); if (tot > lim) toast(t("cx.t.chiAtencao", { tot:fmt(tot), lim:fmt(lim), n:v })); }   // nível é da simulação (Desfazer volta); a atual só muda com Usar simulação como atual
}
const hoje = () => I18n.data();
function cxChange(el0) {
  const d = el0.dataset || {};
  if (d.cxedv && cxSel) { const n = Motor3.lerInt(el0.value); if (n === null) { cxMsg = t("cx.t.intEx"); render(); return true; } cxAplicar(cxSel.a, cxSel.i, n); return true; }
  if (d.cxtotal) { const n = Motor3.lerInt(el0.value); if (n === null) { toast(t("comum.digiteInt")); render(); return true; } cxTotal(d.cxtotal, n); return true; }
  if (d.nivel) { const n = Motor3.lerInt(el0.value); if (n === null) { toast(t("cx.t.nivelNum")); render(); return true; } definirNivel(n, true); return true; }
  if (d.chi) {
    const n = Motor3.lerInt(el0.value); if (n === null) { toast(t("comum.digiteInt")); render(); return true; }
    const v = Math.max(Motor3.CHI_MIN, Math.min(Motor3.CHI_MAX, n));
    if (n < Motor3.CHI_MIN) toast(t("cx.t.chiMin")); else if (n > Motor3.CHI_MAX) toast(t("cx.t.chiMax", { max:fmt(Motor3.CHI_MAX) }));
    const atualChi = { ...ZERO5(), ...(estado.sim.chi || {}) }, lim = Motor3.chiTotalNivel(estado.sim.nivel ?? 0);
    const outros = ATRIBUTOS.filter(k => k !== d.chi).reduce((x, k) => x + (+atualChi[k] || 8), 0), maxAqui = Math.max(Motor3.CHI_MIN, lim - outros);
    let vf = v; if (vf > maxAqui && vf > (+atualChi[d.chi] || 8)) { vf = Math.max(+atualChi[d.chi] || 8, maxAqui); toast(t("cx.t.chiLim", { n:estado.sim.nivel ?? 0, lim:fmt(lim), k:d.chi, v:fmt(vf) })); }
    atualChi[d.chi] = vf; estado.sim.chi = atualChi; salvar(); render(); return true;
  }
  if (d.pel) {
    const s = String(el0.value).trim(), tc = telaC() || { valores:{}, foto:null };
    if (s === "" || s === "—") { delete tc.valores[d.pel]; gravarTelaC(tc); render(); return true; }
    const n = Motor3.lerInt(s);
    if (n === null) { toast(t("cx.t.intTc", { ex:fmt(141590) })); render(); return true; }
    if (n < 0) { toast(t("cx.t.tcNeg1")); render(); return true; }
    if (n > Motor3.TELAC_MAX) { toast(t("cx.t.tcAlto1", { max:fmt(Motor3.TELAC_MAX) })); render(); return true; }
    tc.valores[d.pel] = n; gravarTelaC(tc, true); render(); return true;
  }
  if (d.com !== undefined) {
    const n = Motor3.lerInt(el0.value); if (n === null) { toast(t("comum.digiteInt")); render(); return true; }
    estado.sim.comrade ||= { Res:[0, 0, 0, 0] }; estado.sim.comrade.Res = [...(estado.sim.comrade.Res || [0, 0, 0, 0])];
    estado.sim.comrade.Res[+d.com] = Math.max(0, Math.min(Motor3.COMRADE_MAX, n)); salvar(); render(); return true;
  }
  return false;
}
function cxKey(e) {
  const t = e.target;
  // Enter nos campos de Chi e Tela C vai para o próximo campo.
  if (e.key === "Enter" && t.matches?.("[data-chi],[data-pel]")) {
    e.preventDefault(); const sel = t.dataset.chi ? "[data-chi]" : "[data-pel]"; const k = [...document.querySelectorAll(sel)].indexOf(t);
    t.blur(); setTimeout(() => { const n = document.querySelectorAll(sel)[k + 1]; if (n) { n.focus(); n.select?.(); } }, 0); return true;
  }
  if (e.key === "Enter" && t.matches?.("[data-cxedv],[data-cxtotal],[data-nivel],[data-com]")) { e.preventDefault(); t.blur(); return true; }
  if (e.key === "Escape" && cxSel && t.closest?.("#cxeditor,.cxchips")) { const s = cxSel; cxSel = cxPend = cxMsg = null; render(); $(`[data-fk="chip-${s.a}-${s.i}"]`)?.focus(); return true; }
  if (!t.matches?.("[data-cxchip]")) return false;
  const a = t.dataset.a, i = +t.dataset.i;
  const ir = (na, ni) => { ni = (ni + 10) % 10; if (cxSel) cxSel = { a:na, i:ni }; cxPend = cxMsg = null; render(); $(`[data-fk="chip-${na}-${ni}"]`)?.focus(); };
  const ks = { ArrowRight:() => ir(a, i + 1), ArrowLeft:() => ir(a, i - 1), ArrowDown:() => ir(ATRIBUTOS[(ATRIBUTOS.indexOf(a) + 1) % 5], i), ArrowUp:() => ir(ATRIBUTOS[(ATRIBUTOS.indexOf(a) + 4) % 5], i), Home:() => ir(a, 0), End:() => ir(a, 9) };
  if (ks[e.key]) { e.preventDefault(); ks[e.key](); return true; }
  const foca = () => $(`[data-fk="chip-${a}-${i}"]`)?.focus();
  if (e.key.toLowerCase() === "m") { e.preventDefault(); garantirElx(a); estado.sim.elixirP[a][i] = false; estado.sim.elixir[a][i] = ELIXIR_MAX[i]; salvar(); render(); foca(); return true; }
  if (e.key.toLowerCase() === "p") { e.preventDefault(); cxSel = { a, i }; cxTipo(a, i, !ehPrem(a, i)); foca(); return true; }
  if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); garantirElx(a); estado.sim.elixirP[a][i] = false; estado.sim.elixir[a][i] = 0; salvar(); render(); foca(); return true; }
  if (/^[0-9-]$/.test(e.key)) { e.preventDefault(); cxSel = { a, i }; cxPend = cxMsg = null; render(); const inp = $("[data-cxedv]"); if (inp) { inp.focus(); inp.value = e.key; } return true; }
  return false;
}

