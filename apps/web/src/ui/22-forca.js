// ---------- Ordem do baú: mais forte à esquerda (e em cima), mais fraco à direita ----------
// "Força" = quanto o item aumenta o dano estimado de um personagem nível 252 vazio, calculado pelo próprio motor.
//  Armas: dano estimado com a arma (Bracer: dano CK da arma × Weapon Dmg). Demais itens: diferença de Damage + CK Dmg
//  em cima de uma arma de referência (assim Weapon Dmg % de relic/roupa também conta). Sets: todas as peças juntas.
// Critério simples e igual para todos; empate decide pelo Crit e depois pelo nome.
const FORCA_REF_ARMA = "spear";
const FORCA_SLOT = { Hat:"Hat", Jacket:"Jacket", Pants:"Pants", Wristbands:"Wristbands", Boots:"Boots", Deco:"Deco" };
const PALAVRA_ARMA = /\s+(Sword|Saber|Staff|Dagger|Axe|Wheels?|Spear|Spade|Polearm|Bracers?|Gloves?|Hands and Feet)\s*$/i;
let forcaMemo = new Map(), forcaDoCat = null;
function forcaCalc(slots) {
  const b = Motor3.sanearBuild({ nivel:252, slots }).build;
  return Motor3.calcular(b, cat, BASE_PADRAO).r;
}
function forcaBase() { if (!forcaMemo.has("_base")) forcaMemo.set("_base", forcaCalc(cat.item(FORCA_REF_ARMA) ? { arma:FORCA_REF_ARMA } : {})); return forcaMemo.get("_base"); }
// Slots onde as peças entram (na ordem), para medir um item ou um set inteiro.
function forcaSlots(itens) {
  const cont = {}, s = cat.item(FORCA_REF_ARMA) ? { arma:FORCA_REF_ARMA } : {};
  for (const it of itens) {
    const n = cont[it.tipo] = (cont[it.tipo] || 0) + 1;
    if (it.tipo === "Relic") s["R" + n] = it.id;
    else if (it.tipo === "Belonging") { if (n <= 2) s["Belonging" + n] = it.id; }
    else if (it.tipo === "Bag") { const b = (it.par === "34" ? 2 : 0) + n; if (n <= 2) s["Bag" + b] = it.id; }
    else if (FORCA_SLOT[it.tipo]) { if (n === 1) s[FORCA_SLOT[it.tipo]] = it.id; }
  }
  return s;
}
const forcaDano = r => (r.Dmg + r.DmgMax) / 2 + (r.CKDmg || 0);
function forcaItem(it) {
  if (forcaDoCat !== cat) { forcaMemo = new Map(); forcaDoCat = cat; }
  if (forcaMemo.has(it.id)) return forcaMemo.get(it.id);
  let v = 0;
  try {
    if (it.tipo === "arma") {
      const r = forcaCalc({ arma:it.id });
      v = (r.Dmg + r.DmgMax) / 2;
      if (it.dano_tipo === "ck") v += ((it.dano_min || it.dano_max || 0) + (it.dano_max || 0)) / 2 * (1 + r.WD / 100);
    } else v = forcaDano(forcaCalc(forcaSlots([it]))) - forcaDano(forcaBase());
  } catch { v = 0; }
  forcaMemo.set(it.id, v); return v;
}
function forcaGrupo(itens) {
  const k = "set:" + itens.map(i => i.id).join(",");
  if (forcaDoCat !== cat) { forcaMemo = new Map(); forcaDoCat = cat; }
  if (!forcaMemo.has(k)) { let v = 0; try { v = itens.length === 1 || itens[0]?.tipo === "Deco" ? Math.max(...itens.map(forcaItem)) : forcaDano(forcaCalc(forcaSlots(itens))) - forcaDano(forcaBase()); } catch { v = 0; } forcaMemo.set(k, v); }
  return forcaMemo.get(k);
}
const porForca = (a, b) => forcaItem(b) - forcaItem(a) || ((b.ef?.Crit || 0) - (a.ef?.Crit || 0)) || a.nome.localeCompare(b.nome);
const ordenarForca = itens => itens.slice().sort(porForca);
// Grupos com set: o set mais forte em cima; "sem conjunto" fica por último, com os itens do mais forte ao mais fraco.
function ordenarGruposForca(gs) {
  const comSet = gs.filter(g => g.set).sort((a, b) => forcaGrupo(b.itens) - forcaGrupo(a.itens) || a.nome.localeCompare(b.nome));
  return [...comSet, ...gs.filter(g => !g.set).map(g => ({ ...g, itens:ordenarForca(g.itens) }))];
}
// Modelo (série) de uma arma: o nome sem a palavra do tipo ("Glacial Sapphire Willow Sword" → "Glacial Sapphire Willow").
const modeloDaArma = it => (it.nome || "").replace(PALAVRA_ARMA, "").trim() || it.nome;
function gruposArmas() {
  const todas = cat.itens.filter(i => i.tipo === "arma");
  if (ui.modoArmas === "modelo") {
    const m = new Map(); for (const it of todas) { const k = modeloDaArma(it); if (!m.has(k)) m.set(k, []); m.get(k).push(it); }
    const ordemTipo = Object.keys(cat.armasPorSubtipo());
    return [...m.entries()].map(([k, itens]) => ({ k:"mod:" + k, nome:k, itens:itens.slice().sort((a, b) => ordemTipo.indexOf(a.subtipo) - ordemTipo.indexOf(b.subtipo) || a.nome.localeCompare(b.nome)), _f:Math.max(...itens.map(forcaItem)) }))
      .sort((a, b) => b._f - a._f || a.nome.localeCompare(b.nome));
  }
  const o = cat.armasPorSubtipo();
  return Object.keys(o).filter(k => o[k].length).map(k => ({ k, nome:k === "Outro" ? t("dados.outro") : k, itens:ordenarForca(o[k]) }));
}
function seletorModoArmas() {
  const m = ui.modoArmas === "modelo" ? "modelo" : "tipo";
  const b = (v, k) => `<button class="cap sm ${m === v ? "on" : "ghost"}" data-modo-armas="${v}" aria-pressed="${m === v}">${t(k)}</button>`;
  return `<div class="ordw" role="group" aria-label="${esc(t("bag.agrupar"))}"><span>${esc(t("bag.agrupar"))}</span>${b("tipo", "bag.porTipo")}${b("modelo", "bag.porModelo")}<small>${esc(t("bag.ordemForca"))}</small></div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-modo-armas]"); if (!b) return;
  e.stopPropagation(); ui.modoArmas = b.dataset.modoArmas; ui.filtro = "todas"; salvar(); renderBau();
}, true);
