// ---------- Coluna do meio: botões verticais (acordeão) ----------
// Barra de painéis (rail): um painel aberto por vez no centro. "eq" = bags.
const PAINEIS = [["eq", "Equipments", "pn.eq"], ["ref", "Refinements", "pn.ref"], ["orn", "Ornaments", "pn.orn"], ["elx", "Chi & Elixirs", "pn.elx"], ["yy", "YYSB Comrade", "pn.yy"]];   // nome do jogo (igual em todos os idiomas) + chave da dica
const PAINEL_IDS = PAINEIS.map(p => p[0]);
const ehCelular = () => matchMedia("(max-width:760px)").matches;
let painelAnterior;
let ornAlvo = null, ornBusca = "";
const efOrnP = (o, slot) => (Motor3.efOrn ? Motor3.efOrn(o, slot) : (slot === "arma" ? o.ef_arma : o.ef_roupa)) || {};
const icoOrn = o => o.thumb ? `<img src="${esc(o.thumb)}" alt="">` : `<span class="mono">${esc(SIGLA(o))}</span>`;

function painelRef() {
  const ref = Motor3.estadoRefino(estado.sim, cat);
  const semTab = ref.some(r => r.slot !== "arma" && !r.temTabela);
  const linhaRef = r => {
    const it = cat.item(estado.sim.slots[r.slot]);
    return `<div class="rrow ${r.slot === "arma" ? "arma" : ""}"><div><b>${r.slot === "arma" ? "Weapon" : r.slot}</b><small>${esc(nomeCurto(it.nome))}${r.slot !== "arma" && r.scroll !== undefined ? ` · <span class='gd'>= +${r.total}</span>` : ""}${r.nivel >= Motor3.refMax(r.slot) && !(r.slot !== "arma" && r.scroll !== undefined) ? ` · <span class='gd'>${t("ref.maxN", { n:Motor3.refMax(r.slot) })}</span>` : ""}</small></div>
      <div class="rc">${stepper(r.slot, "refino", r.nivel, Motor3.refMax(r.slot))}${r.scroll !== undefined ? `<span class="pls">+</span>${stepper(r.slot, "scroll", r.scroll ?? 0, Motor3.SCROLL_MAX)}${r.slot === "arma" ? `<span class="tot">= +${r.total}</span>` : ""}` : ""}${r.slot !== "arma" && r.tipo ? `<span class="seg" role="group" aria-label="${t("ref.tipo")}">${[["ck","Chi Kung"],["phys","Physical"]].map(([k, n]) => `<button class="${r.tipo === k ? "on" : ""}" data-rt="${r.slot}" data-v="${k}" aria-pressed="${r.tipo === k}">${n}</button>`).join("")}</span>` : ""}</div>
      ${r.estimado ? `<p class="rdano"><small>${t("ref.physEst")}</small></p>` : ""}
      ${r.slot === "arma" && it.dano_max ? (() => { const d = danoRefino(it.dano_max, r.total), d0 = danoRefino(it.dano_max, (it.refino_ref || 0) + (it.scroll_ref || 0)); return `<p class="rdano">${t("ref.dano", { min:fmt(it.dano_min), max:fmt(it.dano_max), d:fmt(d) })} ${d !== d0 ? `<span class="dl ${d > d0 ? "up" : "dn"}">${d > d0 ? "▲" : "▼"} ${fmt(Math.abs(d - d0))}</span>` : ""}<small>${t("ref.danoNota")}</small></p>`; })() : ""}</div>`;
  };
  const resumo = ref.length ? ref.map(r => `<span class="chip"><em>${r.slot === "arma" ? "Weapon" : r.slot}</em> +${r.total ?? r.nivel}</span>`).join("") : `<small>${t("ref.nada")}</small>`;
  const corpo = ref.length ? `<div class="refl">${ref.map(linhaRef).join("")}</div>` + (semTab ? `<p class="hint">${t("ref.semTab")}</p>` : "") : `<p class="hint">${t("ref.equipe")}</p>`;
  return { resumo, corpo };
}

function blocoPeca(slot) {
  const it = cat.item(estado.sim.slots?.[slot]); const n = Catalogo.SLOT[slot].orn; const lst = estado.sim.orn?.[slot] || [];
  if (!it) return `<div class="opeca vaz"><span class="ic sm" style="--c:#3a3d44">+</span><div><b>${slot === "arma" ? "Weapon" : slot}</b><small>${t("orn.nadaEq")}</small></div></div>`;
  const usados = lst.slice(0, n).filter(Boolean).length;
  const furo = i => { const o = cat.ornamento(lst[i]); const on = ornAlvo && ornAlvo.slot === slot && ornAlvo.i === i;
    return `<button class="ofu ${o ? "chei" : ""} ${on ? "on" : ""}" data-ofu="${slot}" data-i="${i}" aria-pressed="${on}" aria-label="${esc(NOME_SLOT[slot])} slot ${i + 1}: ${esc(o ? o.nome : t("comum.vazio"))}" title="${esc(o ? o.nome + " — " + descEf(efOrnP(o, slot)) : t("orn.slotVazio", { n:i + 1 }))}">${o ? icoOrn(o) : `<span class="pl">${i + 1}</span>`}</button>`; };
  // efeito agrupado (ornamentos iguais viram "4×")
  const grupos = {}; lst.slice(0, n).forEach(id => { if (id && cat.ornamento(id)) grupos[id] = (grupos[id] || 0) + 1; });
  const efs = Object.entries(grupos).map(([id, q]) => { const o = cat.ornamento(id); return `<li><span>${q}× ${esc(o.nome)}</span><small>${esc(descEf(efOrnP(o, slot)))}${q > 1 ? t("orn.cada") : ""}</small></li>`; }).join("");
  const pick = ornAlvo && ornAlvo.slot === slot && ornAlvo.onde !== "det" ? ornPickHTML(slot) : "";
  return `<div class="opeca ${pick ? "pk" : ""}"><div class="oph">${thumb(it, "ic sm")}<div><b>${slot === "arma" ? "Weapon" : slot}</b><small>${esc(nomeCurto(it.nome))}</small></div><span class="oq ${usados === n ? "full" : ""}">${usados}/${n}</span></div>
    <div class="ofus" style="--n:${n}">${Array.from({ length:n }, (_, i) => furo(i)).join("")}</div>${efs ? `<ul class="oefs">${efs}</ul>` : ""}${pick}</div>`;
}
// Busca de ornamento de um slot (painel Ornaments e cartão do item equipado usam a mesma).
function ornPickHTML(slot) {
  const n = Catalogo.SLOT[slot].orn; const lst = estado.sim.orn?.[slot] || [];
    const q = semAcento(ornBusca); const ops = cat.ornamentosPara(slot).filter(o => !q || semAcento(o.nome + " " + descEf(efOrnP(o, slot))).includes(q));
    const atual = lst[ornAlvo.i];
    return `<div class="opick"><div class="ophd"><b>${t("orn.slotN", { n:ornAlvo.i + 1 })}</b><small>${t(slot === "arma" ? "orn.efArma" : "orn.efRoupa")}</small><button class="x sm" data-oact="fechar" aria-label="${t("orn.fecharEsc")}">×</button></div>
      <div class="row"><button class="cap ghost sm" data-oact="esvaziar" ${atual ? "" : "disabled"}>${t("orn.esvaziar")}</button><button class="cap ghost sm" data-oact="repetir" ${(atual || lst[0]) ? "" : "disabled"}>${t("orn.repetir", { n })}</button></div>
      ${cat.ornamentosPara(slot).length > 6 ? `<label class="busca bs"><span>⌕</span><input type="search" data-fk="ornbusca" data-ornbusca value="${esc(ornBusca)}" placeholder="${t("orn.buscar")}" aria-label="${t("orn.buscar")}"></label>` : ""}
      <div class="olist">${ops.map(o => `<button class="oop ${o.id === atual ? "on" : ""}" data-oaplic="${o.id}"><span class="sq">${icoOrn(o)}</span><span><b>${esc(o.nome)}${o.alvo === "ambos" ? ` <span class="ww">W + W</span>` : ""}</b><small>${esc(descEf(efOrnP(o, slot)))}</small></span></button>`).join("") || `<p class="hint">${t(q ? "orn.nenhumBusca" : "orn.nenhumPeca")}</p>`}</div>
      <button class="lnk" data-act="novoorn">${t("orn.cadastrar")}</button></div>`;
}
function painelOrn() {
  const PO = ["arma", ...Catalogo.ORDEM_ROUPAS, "Deco"];
  const tot = PO.reduce((a, s) => a + (estado.sim.slots?.[s] ? Catalogo.SLOT[s].orn : 0), 0);
  const uso = PO.reduce((a, s) => a + (estado.sim.slots?.[s] ? (estado.sim.orn?.[s] || []).slice(0, Catalogo.SLOT[s].orn).filter(Boolean).length : 0), 0);
  const thumbs = PO.flatMap(s => estado.sim.slots?.[s] ? (estado.sim.orn?.[s] || []).slice(0, Catalogo.SLOT[s].orn) : []).filter(Boolean);
  const unicos = [...new Set(thumbs)].slice(0, 6).map(id => cat.ornamento(id)).filter(Boolean);
  const resumo = `<span class="chip"><em>Slots</em> ${uso}/${tot}</span>${unicos.map(o => `<span class="omi" title="${esc(o.nome)}">${icoOrn(o)}</span>`).join("")}`;
  const corpo = `<h4 class="oh">${t("orn.hWeapon")}</h4>${blocoPeca("arma")}
    <h4 class="oh">${t("orn.hWardrobe")}</h4><div class="ogrid">${[...Catalogo.ORDEM_ROUPAS, "Deco"].map(blocoPeca).join("")}</div>
    <p class="hint">${t("orn.dica")}</p>`;
  return { resumo, corpo };
}
