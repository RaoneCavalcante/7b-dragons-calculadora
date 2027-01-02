// ---------- Janela do personagem (ordem do jogo) ----------
// [chave em r, rótulo, sufixo]; chave null = o motor não calcula (mostra "—"). "|" = divisor.
const LINHAS_JOGO = [
  ["Life","Life"],["Vital","Vital"],["Dmg","Damage"],["AR","Attack Rate"],["Def","Defense"],["Dodge","Dodge"],
  ["CKDmg","CK Dmg"],["CKAR","CK Atk Rate"],["CKDef","CK Defense"],["CKDodge","CK Dodge"],
  [null,"Ext Wounds"],[null,"Int Wounds"],[null,"Clan Cont"],[null,"Good Karma"],[null,"Bad Karma"], "|",
  ["Crit","Crit Rate","%"],["CritDmg","Crit Damage","%"],["CritDef","Crit Defense","%"],["WD","Weapon Dmg","%"],
  ["AbsHP","Absorb HP","%"],["AbsVE","Absorb VE","%"],["AtkSpd","Atk Speed","%"], "|",
  ["CastTime","Cast Time","%"],["Cooldown","Cooldown","%"],["PhysRefl","Phys Refl Dmg","%"],["CKRefl","CK Refl Dmg","%"],
  [null,"Phys Refl Down","%"],["CKReflDown","CK Refl Down","%"],["CC","CC Resistance","%"],["MoveSpd","Move Speed","%"],
  ["PvpDef","PVP Def","%"],["PvpDefC","PVP Def (C)","%"],[null,"Block Rate"],["BlockC","Block Rate (C)"],
];
// Percentuais como no jogo (3690%, 43%), sem separador de milhar.
const dC = (a, b, pct) => { const d = (b || 0) - (a || 0); if (Math.abs(d) < 0.005) return "<i></i>"; return `<span class="d ${d > 0 ? "up" : "dn"}" title="${t("win.dif")}">${d > 0 ? "▲" : "▼"}${pct ? fmtP(Math.abs(d)) : fmt(Math.abs(d))}</span>`; };
// Faixa de destaque: Damage e Life em evidência, com a variação da simulação (só quando muda).
// Variação pequena em %; se a build salva é quase vazia (% gigante), mostra o ganho absoluto.
const pctMud = (a, b) => { a = a || 0; b = b || 0; const d = b - a; if (Math.abs(d) < 0.5) return ""; const p = a ? d / a * 100 : Infinity;
  const txt = Math.abs(p) <= 300 ? `${fmtP(Math.abs(p))}%` : fmt(Math.abs(d));
  return `<em class="hv ${d > 0 ? "up" : "dn"}">${d > 0 ? "+" : "−"}${txt}</em>`; };
function heroJanela(A, B) {
  const mn = B.r.Dmg, mx = B.r.DmgMax, dmg = Math.round(mn) === Math.round(mx) ? fmt(mn) : `${fmt(mn)}<span class="hx">~${fmt(mx)}</span>`;
  const est = estado.sim.slots?.arma && !B.r.DmgArmaSemDados && !B.r.DmgArmaCK;
  return `<div class="hero pane" aria-label="${esc(t("win.destaque"))}">
    <div class="hc hd"><small>Damage</small><b>${est ? "≈" : ""}${dmg}</b>${pctMud(A.r.Dmg, mn)}</div>
    <div class="hc hl"><small>Life</small><b>${fmt(B.r.Life)}</b>${pctMud(A.r.Life, B.r.Life)}</div></div>`;
}
function renderJanela(A, B) {
  const ep = cat.epithet(estado.sim.epithet);
  const linha = l => {
    if (l === "|") return `<div class="sdiv"></div>`;
    const [k, nm, suf = ""] = l;
    if (!k) return ui.naoCalc ? `<div class="sr nc"><span>${nm}</span><i></i><b class="na" title="${t("win.naoCalc")}">—</b></div>` : "";
    if (k === "Dmg") { const mn = B.r.Dmg, mx = B.r.DmgMax, txt = Math.round(mn) === Math.round(mx) ? fmt(mn) : `${fmt(mn)}~${fmt(mx)}`;
      const comArma = estado.sim.slots?.arma && !B.r.DmgArmaSemDados && !B.r.DmgArmaCK;
      const marca = B.r.DmgArmaSemDados || B.r.DmgArmaCK;
      const tip = t(B.r.DmgArmaSemDados ? "win.dmgSemDados" : B.r.DmgArmaCK ? "win.dmgCK" : comArma ? "win.dmgEst" : "win.dmgSem");
      return `<div class="sr"><span>${nm}</span>${dC(A.r.Dmg, mn)}<b title="${esc(tip)}">${comArma ? "≈" : ""}${txt}${marca ? `<sup class="ast" aria-label="${esc(tip)}">*</sup>` : ""}</b></div>`; }
    const v = B.r[k], max = LIMITES[k] !== undefined && v >= LIMITES[k];
    const val = suf ? fmtP(v) + "%" : fmt(v);
    const fl = k === "WD" && B.r.WDflat ? ` <small>(+${fmt(B.r.WDflat)})</small>` : "";
    const exc = B.r.Excesso?.[k];
    const tit = exc ? t("win.excesso", { v:fmtP(exc) + "%" }) : max ? t("win.maxTip") : "";
    return `<div class="sr ${max ? "cap1" : ""}"${tit ? ` title="${esc(tit)}"` : ""}><span class="nmw"><span class="nm">${nm}</span>${max ? `<i class="mx" aria-label="${esc(t("win.maxTip"))}"></i>` : ""}${exc ? `<i class="exc" aria-label="${esc(t("win.excesso", { v:fmtP(exc) + "%" }))}"></i>` : ""}</span>${dC(A.r[k], v, !!suf)}<b>${val}${fl}</b></div>`;
  };
  const nRel = RELICS.filter(r => estado.sim.slots?.[r]).length;
  $("#janela").innerHTML = `<div class="jan">
    <div class="jtit"><i class="dia"></i><b>${t("win.pers")}</b><span>${esc(nomeBuild())} · ${nivelOk() ? `Level ${fmt(+(estado.sim.nivel ?? 0))}${nivelEstimado(estado.sim.nivel ?? 0) ? ` <button class="est" data-act="nivel" title="${t("win.estTitle")}">${t("win.estimado")}</button>` : ""}` : `<button class="nivw" data-act="nivel">${t("win.informeNivel")}</button>`}</span><kbd>C</kbd></div>
    <div class="epbar"><button class="epban" data-act="epithet" aria-label="${t("win.trocarEp")}"><small>Epithet</small><b>${esc(ep ? ep.nome : t("comum.nenhum"))}</b><i>▾</i></button></div>
    <div class="jbody">
      <div class="lcol">${heroJanela(A, B)}<div class="stats pane" aria-label="${t("win.atributos")}">${LINHAS_JOGO.map(linha).join("")}<button class="lnk ncb" data-act="naocalc" aria-expanded="${!!ui.naoCalc}">${t(ui.naoCalc ? "win.ocultarNC" : "win.mostrarNC", { n:LINHAS_JOGO.filter(l => l !== "|" && !l[0]).length })}</button></div>
      <div class="util pane">${[["Drop","Item Drop"],["Exp","EXP"],["Gold","Gold Drop"],["Refine",t("win.refino")],["Create",t("win.criacao")]].map(([k, n]) => `<span>${n} <b>${fmtP(B.r.util[k])}%</b></span>`).join("")}<span>${t("win.bonusRes")} <b>${fmtP(B.r.ResPct)}%</b></span>
        ${estado.sim.slots?.arma ? `<p>${t("win.notaDmg")}</p>` : ""}</div>${blocoCombate(A, B)}</div>
      <div class="eq">
        <div class="eqg pane"><div class="grade">${GRADE.map(celula).join("")}</div>
          <div class="sep"><span>Relics</span><span class="sepd">${nRel}/16${vassBtn("relics", "mini")}</span></div><div class="grade">${RELICS.map(celula).join("")}</div></div>
        <div class="detm">${detalheHTML()}</div>
        <div class="basew">
          <div class="at pane" aria-label="${t("win.atrBase")}">${ATRIBUTOS.map(k => `<div class="ar"><span>${k}</span><b><span class="av">${fmt(B.verde[k])}<i>+${fmt(B.elix[k])}</i></span>${dC(A.tot[k], B.tot[k])}</b></div>`).join("")}</div>
          <div class="yy pane" aria-label="${t("win.resist")}">${RES.map(k => `<div class="yr"><span>${k}</span><b>${fmt(B.r[k])}${dC(A.r[k], B.r[k])}</b></div>`).join("")}</div>
        </div>
      </div>
    </div></div>`;
}

// ---------- Equipamento ----------
function celula(s) {
  if (!s) return `<div class="cell void"></div>`;
  const it = cat.item(estado.sim.slots?.[s]); const def = Catalogo.SLOT[s];
  const mud = (estado.atual.slots?.[s] || "") !== (estado.sim.slots?.[s] || "") || JSON.stringify(estado.atual.orn?.[s] || []) !== JSON.stringify(estado.sim.orn?.[s] || []);
  const rf = def.refino && it ? (estado.sim.refino?.[s] ?? it.refino_ref ?? 0) + (Motor3.aceitaScroll(s, it) ? (estado.sim.scroll?.[s] ?? it.scroll_ref ?? 0) : 0) : null;
  const furos = def.orn && it ? (estado.sim.orn?.[s] || []).filter(Boolean).length : null;
  return `<button class="cell ${it ? (it.thumb ? "img" : "") : "empty"} ${sel === s ? "sel" : ""} ${mud ? "mud" : ""}" data-slot="${s}" style="--c:${it ? corItem(it) : "#3a3d44"}" aria-label="${esc(NOME_SLOT[s] + ": " + (it ? it.nome : t("comum.vazio")))}">
    ${it ? (it.thumb ? `<img src="${esc(it.thumb)}" alt="">` : `<span class="sg">${esc(SIGLA(it))}</span>`) : `<span class="pl">+</span>`}
    ${rf ? `<span class="rf">+${rf}</span>` : ""}${furos !== null ? `<span class="fu">${"●".repeat(furos)}${"○".repeat(def.orn - furos)}</span>` : ""}
    <span class="lb">${esc(it ? nomeCurto(it.nome) : NOME_SLOT[s].replace(/ \(.*\)$/, ""))}</span></button>`;
}
function stepper(slot, tipo, val, max) {
  val = +val || 0;   // item sem refino de referência (null) = +0, não "+null"
  return `<div class="stp ${val >= max ? "max" : ""}" role="group" aria-label="${tipo === "scroll" ? t("win.scroll") : t("win.refino")} ${NOME_SLOT[slot]}">
    <button data-rf="${slot}" data-k="${tipo}" data-d="-1" ${val <= 0 ? "disabled" : ""} aria-label="${t("comum.diminuir")}">−</button><b tabindex="0" data-rfv="${slot}" data-k="${tipo}">+${val}</b><button data-rf="${slot}" data-k="${tipo}" data-d="1" ${val >= max ? "disabled" : ""} aria-label="${t("comum.aumentar")}">+</button></div>`;
}
