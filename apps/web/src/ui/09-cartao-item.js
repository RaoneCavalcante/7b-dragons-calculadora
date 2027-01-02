// ---------- Cartão do item no estilo do tooltip do jogo ----------
// O mesmo cartão serve o tooltip da bag (só leitura) e o detalhe do item equipado (com as partes interativas:
// refino, slots de ornamento e Sealed Extension). As linhas usam o texto do jogo (inglês, como no cliente) e a ordem
// dos prints: Relic/Belonging = conjunto (verde) → tipo → linhas brancas → Sealed Extension → peças do conjunto;
// arma = linhas vermelhas → tipo + Refine → Damage → slots; roupa/Deco/Bag = linhas roxas → conjunto → tipo → slots → peças.
const gN = v => String(Math.round((+v || 0) * 100) / 100);
const gMil = v => gN(v * 100) + "/10000";
const gCC = v => `Resists the occurence of one or more crowd control effects at a ${gN(v)}% chance. (Stun, Paralysis, Silence, Sleep, Disrupted Nerves, Poison, Nerve Poison, Lethal Poison, Confusion, Darkness, Shackles, Fear, Blindness, and Bleeding)`;
const G_LINHA = {
  Life:v => `Maximum Life increases by ${gN(v)}`, Vital:v => `Maximum Vital Energy increased by ${gN(v)}`,
  PCKDmg:v => `Physical/Chi Kung Damage increases by ${gN(v)}`, PCKDef:v => `Physical/CK Defense increases by ${gN(v)}`,
  CritDmg:v => `Damage increases by ${gN(v)}% on Critical Hit`, Crit:v => `Critical Rate increases by ${gMil(v)}`,
  CritDef:v => `Critical Defense increases by ${gN(v)}%`, Res:v => `All Resistance increases by ${gN(v)}`, ResPct:v => `All Resistance increases by ${gN(v)}%`,
  Attr:v => `All Attribution increases by ${gN(v)}`, AttrPct:v => `All Attributes raised by ${gN(v)}%`, WD:v => `Weapon Damage increased by ${gN(v)}%`,
  YYSB:v => `Increases YYSB Damage by ${gN(v)}`, YinDmg:v => `Yin Damage increases by ${gN(v)}`, YangDmg:v => `Yang Damage increases by ${gN(v)}`,
  SoulDmg:v => `Soul Damage increases by ${gN(v)}`, BodyDmg:v => `Body Damage increases by ${gN(v)}`,
  AbsHP:v => `${gN(v * 10)}/1000 of Damage absorbed into Life`, AbsVE:v => `${gN(v * 10)}/1000 of Damage absorbed into Vital Energy`,
  AtkSpd:v => `Attack Speed increases by ${gN(v)}%`, Drop:v => `Increased every Item Drop Rate by ${gN(v)}%`, Exp:v => `Level up faster with a ${gN(v)}% increase on Exp points`,
  CC:gCC, CKDmgFlat:v => `Chi Kung Damage increases by ${gN(v)}`, Cooldown:v => `Reduce Skill Cooldown/Recast by ${gN(v)}%`, CastTime:v => `Reduce Skill Re-casting time by ${gN(v)}%`,
  AR:v => `Attack Rate ${v > 0 ? "+" : ""}${gN(v)}`, Def:v => `Defense increases by ${gN(v)}`, Dodge:v => `Dodge increases by ${gN(v)}`,
  CKDef:v => `Chi Kung Defense increased by ${gN(v)}`, CKAR:v => `Chi Kung Attack Rate increases by ${gN(v)}`, CKDodge:v => `Chi Kung Dodge increases by ${gN(v)}`,
  VitalPct:v => `Max. Vital Energy increases by ${gN(v)}%`, LifePct:v => `Max. Life increases by ${gN(v)}%`, ARPct:v => `Attack Rating increases by ${gN(v)}%`, CKARPct:v => `Chi Kung Attack Rate increases by ${gN(v)}%`,
  CKCritDodge:v => `Critical Dodge Rate increased by ${gMil(v)}`, PvpDef:v => `(PVP) ${gMil(v)} dmg decrease`, MoveSpd:v => `Movement Speed increases by ${gN(v)}%`,
  Str:v => `Strength increases by ${gN(v)}`, Ess:v => `Essence increases by ${gN(v)}`, Wis:v => `Wisdom increases by ${gN(v)}`, Con:v => `Constitution increases by ${gN(v)}`, Dex:v => `Dexterity increases by ${gN(v)}`,
  YinRes:v => `Yin Resistance increases by ${gN(v)}`, YangRes:v => `Yang Resistance increases by ${gN(v)}`, SoulRes:v => `Soul Resistance increases by ${gN(v)}`, BodyRes:v => `Body Resistance increases by ${gN(v)}`,
  MinWD:v => `Min Weapon Damage increases by ${gN(v)}`, MaxWD:v => `Max Weapon Damage increases by ${gN(v)}`,
  PhysRefl:v => `Physical Damage reflection ${gN(v)}% increase`, CKRefl:v => `Chi Kung Damage reflection ${gN(v)}% increase`, CKReflDown:v => `Offset Physical/Chi Kung damage reflect by ${gN(v)}%`,
  MinWDPct:v => `Min Weapon Damage increases by ${gN(v)}%`, MaxWDPct:v => `Max Weapon Damage increases by ${gN(v)}%`, PhysDmgPct:v => `Physical Damage increases by ${gN(v)}%`,
  YinDmgPct:v => `Yin Damage increases by ${gN(v)}%`, YangDmgPct:v => `Yang Damage increases by ${gN(v)}%`, SoulDmgPct:v => `Soul Damage increases by ${gN(v)}%`, BodyDmgPct:v => `Body Damage increases by ${gN(v)}%`,
  CKDmgPct:v => `Chi Kung Damage increases by ${gN(v)}%`, DefPct:v => `Defense increases by ${gN(v)}%`, WDflat:v => `Weapon Damage increases by ${gN(v)}`, Gold:v => `Gold Drop Rate increases by ${gN(v)}%`,
};
// Linhas internas da calculadora ("medido, oculto") não existem no tooltip do jogo.
const gLinha = (k, v) => /Med$/.test(k) ? null : G_LINHA[k] ? G_LINHA[k](v) : `${efNome(k)} ${v > 0 ? "+" : ""}${fmt(v, 2)}`;
const gLis = (ef, cls) => Object.entries(ef || {}).map(([k, v]) => { const s = gLinha(k, v); return s ? `<li class="${cls}">${esc(s)}</li>` : ""; }).join("");
const gCorItem = it => it.tipo === "arma" ? "gr" : (it.tipo === "Relic" || it.tipo === "Belonging") ? "gw" : "gp";
const gTipo = it => it.tipo === "Belonging" ? "Belonging Items (Cash)" : it.tipo === "arma" ? (it.subtipo || "Weapon") : (it.subtipo || it.tipo);
let rfEd = null;   // slot com o atalho de refino aberto no cartão do item equipado
// Refino mostrado como no jogo: "Refine +18 +2" (arma com scroll) / "Refine +15".
function gRefino(it, slotEq) {
  if (!(it.tipo === "arma" || Catalogo.ORDEM_ROUPAS.includes(it.tipo))) return null;
  const er = slotEq && Catalogo.SLOT[slotEq]?.refino ? Motor3.estadoRefino(estado.sim, cat).find(e => e.slot === slotEq) : null;
  const nv = er ? er.nivel ?? 0 : it.refino_ref ?? 0, sc = (it.tipo === "arma" || it.aceita_scroll) ? (er ? er.scroll ?? 0 : it.scroll_ref ?? 0) : 0;
  return { er, nv, sc, txt:`Refine +${nv}${sc ? ` +${sc}` : ""}`, total:nv + sc };
}
// Conjunto: linhas verdes (ativas) / apagadas (inativas), linhas [Set] ciano e a lista de peças (equipadas em amarelo).
function gConjunto(it) {
  const s = it.set && cat.set(it.set); if (!s) return { verde:"", ciano:"", pecas:"" };
  const at = calcAtual.sim.setsAtivos.find(x => x.id === s.id); const ativas = at ? at.ativas : 0, n = at ? at.pecas : 0;
  const verde = (s.linhas || []).map((ef, i) => gLis(ef, i < ativas ? "gg" : "gi")).join("");
  // Quantas peças acendem cada linha ainda não foi visto num print: aviso discreto pedindo o print peça por peça.
  const pend = s.ativacao_pendente && (s.linhas || []).length ? `<li class="gpend">${esc(t("set.pendente"))}</li>` : "";
  const ciano = Object.entries(s.ciano || {}).map(([k, tab]) => { const ks = Object.keys(tab).map(Number).filter(q => q <= n).sort((a, b) => b - a); const v = ks.length ? tab[ks[0]] : 0; const l = v ? gLinha(k, v) : null; return l ? `<li class="gc2">[Set] ${esc(l)}</li>` : ""; }).join("");
  const ps = cat.itens.filter(x => x.set === s.id);
  const pecas = ps.length > 1 ? `<ul class="gcp">${ps.slice(0, 10).map(x => `<li class="${ehEquipado(x.id) ? "on" : ""}">${esc(x.nome)}</li>`).join("")}</ul>` : "";
  return { verde:verde + pend, ciano, pecas };
}
// Sealed Extension no texto do jogo. Só Relic e Belonging (Motor3.temSelado); em qualquer outro tipo não aparece nada.
function gSelado(it, slotEq, edita) {
  const tipoOk = it.tipo === "Relic" || it.tipo === "Belonging"; if (!tipoOk) return "";
  if (edita) return seladoHTML(slotEq);
  const mx = slotEq ? Motor3.seladoMax(estado.sim, cat, slotEq) : (Number.isInteger(it.sealed_max) ? it.sealed_max : null);
  const lines = slotEq ? estado.sim.sealed?.[slotEq]?.lines || [] : [];
  if (!mx && !lines.length) return "";
  const cheio = mx !== null && lines.length >= mx;
  return `<div class="gsl"><p class="gslh">Sealed Extension ${cheio ? "Unavailable" : "Available"} (${lines.length}/${mx ?? "?"})</p>${lines.length ? `<ul>${lines.map(l => `<li>${esc(slLinhaJogo(l))}</li>`).join("")}</ul>` : ""}</div>`;
}
const slLinhaJogo = l => { const o = Motor3.SELADO[l.opt]; return `${l.grade ? `[${SL_GRAU_NOME[l.grade]}] ` : ""}${o.en} ${fmt(l.val, 2)}${o.unid} increase`; };
// Slots de ornamento no fim do cartão (arma, roupas e Deco: 4 por padrão), com as linhas dos ornamentos aplicados embaixo.
function gOrnamentos(it, slotEq, edita) {
  const n = slotEq ? Catalogo.SLOT[slotEq]?.orn : ((it.tipo === "arma" || it.tipo === "Deco" || Catalogo.ORDEM_ROUPAS.includes(it.tipo)) ? 4 : 0);
  if (!n) return "";
  const lst = slotEq ? (estado.sim.orn?.[slotEq] || []) : [];
  const furo = i => { const o = cat.ornamento(lst[i]); const nm = o ? o.nome : t("comum.vazio");
    if (!edita) return `<span class="gof ${o ? "chei" : ""}" title="${esc(nm)}">${o ? icoOrn(o) : ""}</span>`;
    const on = ornAlvo && ornAlvo.onde === "det" && ornAlvo.slot === slotEq && ornAlvo.i === i;
    return `<button class="gof ${o ? "chei" : ""} ${on ? "on" : ""}" data-ofu="${slotEq}" data-i="${i}" data-onde="det" aria-pressed="${on}" aria-label="${esc(t("orn.slotN", { n:i + 1 }) + ": " + nm)}" title="${esc(nm)}">${o ? icoOrn(o) : `<span class="pl">+</span>`}</button>`; };
  const efs = lst.slice(0, n).map(id => cat.ornamento(id)).filter(Boolean).map(o => gLis(efOrnP(o, slotEq || (it.tipo === "arma" ? "arma" : "Hat")), "go")).join("");
  const pick = edita && ornAlvo && ornAlvo.onde === "det" && ornAlvo.slot === slotEq ? ornPickHTML(slotEq) : "";
  return `<div class="gco"><div class="gofs" style="--n:${n}">${Array.from({ length:n }, (_, i) => furo(i)).join("")}</div>${pick}${efs ? `<ul class="gcl">${efs}</ul>` : ""}</div>`;
}
// Atalho de refino: níveis em chips (arma 0..18, roupa 0..15) + Scroll 0/+1/+2 na arma (+18 +1 = +19, +18 +2 = +20).
function gRefEditor(slot, rf) {
  const it = cat.item(estado.sim.slots?.[slot]); const mx = Motor3.refMax(slot), er = rf.er;
  const chips = Array.from({ length:mx + 1 }, (_, i) => `<button class="rfc ${i === rf.nv ? "on" : ""}" data-rfset="${slot}" data-v="${i}" aria-pressed="${i === rf.nv}">+${i}</button>`).join("");
  const comSc = Motor3.aceitaScroll(slot, it), scroll = comSc ? `<div class="rfsc" role="group" aria-label="Scroll"><span>Scroll</span>${[0, 1, 2].map(v => `<button class="rfc ${v === rf.sc ? "on" : ""}" data-rfsc="${slot}" data-v="${v}" aria-pressed="${v === rf.sc}">${v ? "+" + v : "0"}</button>`).join("")}<b class="tot">= +${rf.total}</b></div>` : "";
  const tipo = slot !== "arma" && er?.tipo ? `<span class="seg" role="group" aria-label="${t("ref.tipo")}">${[["ck","Chi Kung"],["phys","Physical"]].map(([k, nm]) => `<button class="${er.tipo === k ? "on" : ""}" data-rt="${slot}" data-v="${k}" aria-pressed="${er.tipo === k}">${nm}</button>`).join("")}</span>` : "";
  return `<div class="gre" role="group" aria-label="${esc(t("win.refino") + " " + NOME_SLOT[slot])}"><div class="greh"><b>Refine</b><small>${t("gc.refLim", { max:mx })}${comSc ? " · " + t(slot === "arma" ? "gc.scrollLim" : "gc.scrollLimR") : ""}</small><button class="x sm" data-rfopen="${slot}" aria-label="${t("comum.fechar")}">×</button></div>
    <div class="rfcs">${chips}</div>${scroll}${tipo}${er?.estimado ? `<p class="hint">${t("ref.physEst")}</p>` : ""}${it && !er?.temTabela && slot !== "arma" ? "" : ""}</div>`;
}
// Cartão completo. ctx: { slotEq: slot onde o item está (ou null), edita: partes interativas (detalhe do equipado), fechar: ação do × }
function cartaoItem(it, ctx = {}) {
  const { slotEq = null, edita = false, fechar = "" } = ctx;
  const rf = gRefino(it, slotEq); const cj = gConjunto(it); const cor = gCorItem(it);
  const rfTag = rf ? (edita && rf.er ? `<button class="gcrf ${rfEd === slotEq ? "on" : ""}" data-rfopen="${slotEq}" aria-expanded="${rfEd === slotEq}" aria-label="${esc(t("gc.refAria", { slot:NOME_SLOT[slotEq] }))}">${esc(rf.txt)} <span aria-hidden="true">▾</span></button>` : `<span class="gcrt">${esc(rf.txt)}</span>`) : "";
  const tipoLn = `<p class="gctp"><span>${esc(gTipo(it))}</span>${rfTag}</p>`;
  const dano = it.tipo === "arma" && it.dano_max ? `<p class="gcd">Damage ${gN(it.dano_min || it.dano_max)} to ${gN(it.dano_max)} +${gN(danoRefino(it.dano_max, rf ? rf.total : 0))}</p>` : "";
  // Roupa: as linhas do refino ([Chi Kung]/[Physical], "valor × nível") ficam depois da linha do tipo, como no jogo.
  const rl = Catalogo.ORDEM_ROUPAS.includes(it.tipo) && it.refino_linhas && it.refino_linhas.por_nivel ? it.refino_linhas : null;
  // Níveis já somados no ef do catálogo (refino + scroll de referência): a parte [Chi Kung] sai das linhas rosa e vai para as [Chi Kung];
  // o que sobra na mesma chave é linha fixa do item (ex.: Movement Speed 150% + [Chi Kung] Movement Speed 17%).
  const niv0 = rl ? (it.refino_ref || 0) + (it.aceita_scroll ? it.scroll_ref || 0 : 0) : 0;
  const efP = rl ? Object.fromEntries(Object.entries(it.ef || {}).map(([k, v]) => [k, k in rl.por_nivel ? (niv0 ? Math.round((v - rl.por_nivel[k] * niv0) * 1e6) / 1e6 : 0) : v]).filter(([, v]) => v)) : it.ef;
  const rotRl = rl ? ((rf?.er?.tipo || rl.tipo) === "phys" ? "[Physical]" : "[Chi Kung]") : "";
  const linRef = rl ? Object.keys(rl.por_nivel).filter(k => k in (it.ef || {})).map(k => { const v = rf && rf.er ? rl.por_nivel[k] * rf.total : niv0 ? rl.por_nivel[k] * niv0 : it.ef[k]; const l = v ? gLinha(k, v) : null; return l ? `<li class="gy">${rotRl} ${esc(l)}</li>` : ""; }).join("") : "";
  const proprio = `<ul class="gcl">${gLis(efP, cor)}</ul>`;
  // [High End]: linha do +15 (amarela quando o refino chega a +15; cinza antes).
  const heOn = rf ? (rf.er ? rf.nv : it.refino_ref ?? 0) >= 15 : false;
  const he = it.high_end && Catalogo.ORDEM_ROUPAS.includes(it.tipo) ? Object.entries(it.high_end).map(([k, v]) => { const l = gLinha(k, v); return l ? `<li class="${heOn ? "gh" : "gi"}">[High End] ${esc(l)}</li>` : ""; }).join("") : "";
  const verde = cj.verde ? `<ul class="gcl">${cj.verde}</ul>` : "";
  const ciano = cj.ciano ? `<ul class="gcl">${cj.ciano}</ul>` : "";
  const ed = edita && rf && rf.er && rfEd === slotEq ? gRefEditor(slotEq, rf) : "";
  const corpo = (it.tipo === "Relic" || it.tipo === "Belonging")
    ? `${verde}${tipoLn}${proprio}${gSelado(it, slotEq, edita)}`
    : it.tipo === "arma" ? `${proprio}${linhasHTML("runas", it, slotEq, edita)}${tipoLn}${ed}${dano}${gOrnamentos(it, slotEq, edita)}`
    : `${proprio}${verde}${tipoLn}${ed}${linRef ? `<ul class="gcl">${linRef}</ul>` : ""}${linhasHTML("adicao", it, slotEq, edita)}${he ? `<ul class="gcl">${he}</ul>` : ""}${ciano}${gOrnamentos(it, slotEq, edita)}`;
  return `<div class="gc" data-gc="${esc(it.id)}"><div class="gch">${thumb(it, "ic gic")}<b class="gcn">${esc(nomeCurto(it.nome))}</b>${fechar ? `<button class="x sm gx" data-act="${fechar}" aria-label="${t("comum.fechar")}">×</button>` : ""}</div>
    ${corpo}${cj.pecas}</div>`;
}

