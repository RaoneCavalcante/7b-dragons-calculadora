// ---------- Baú ----------
// Onde o duplo clique / "Equipar" coloca o item: slot escolhido antes (sel) → ali; senão o 1º vazio da categoria.
// Já equipado ou tudo cheio (Belonging/Relic/Bag) → null (nunca sobrescreve o 1º slot calado). Regras em Motor3.escolherSlot.
function alvoPara(it) { const e = Motor3.escolherSlot(estado.sim, cat, it.id, sel); return e.ok ? e.slot : null; }
function equiparDoBau(id) {
  const it = cat.item(id); if (!it) return toast(t("tip.naoCabe"));
  const e = Motor3.escolherSlot(estado.sim, cat, id, sel);
  if (e.ok) return equiparItem(id, e.slot);
  if (e.motivo === "dup") return toast(t("tip.jaEquipado", { nome:it.nome, slot:NOME_SLOT[e.slot] || e.slot }));
  if (e.motivo === "cheio") return toast(t("tip.slotsCheios", { tipo:it.tipo }), 5000);
  toast(t("tip.naoCabe"));
}
// ---------- Bags (inventário no estilo do jogo) ----------
const ALVO_ORN = { arma:"Weapon", roupa:"Wardrobe", ambos:"Weapon + Wardrobe" };
let pin = null, ornPeca = null, ornFuro = null, colsCache = 5;
const ehEquipado = id => Object.entries(estado.sim.slots || {}).find(([s, v]) => v === id && s !== "arma2");
const casaBusca = it => !busca || semAcento(it.nome + " " + (cat.set(it.set)?.nome || "") + " " + (it.subtipo || it.tipo || "") + " " + descEf(it.ef || it.ef_arma) + " " + descEf(it.ef_roupa)).includes(semAcento(busca));
// Grupos de cada bag: [{k, nome, itens, set?}]
function gruposDaBag(id) { const gs = gruposDaBagBase(id); return ordemGanho() && id !== "orn" ? ordenarPorGanho(gs) : gs; }
function gruposDaBagBase(id) {
  const porSet = gs => gs.map(g => ({ k:g.set ? g.set.id : "_", nome:g.set ? nomeD(g.set.nome) : t("bag.semConjunto"), itens:g.itens, set:g.set }));
  if (id === "roupa") return Catalogo.ORDEM_ROUPAS.map(t => ({ k:t, nome:t, itens:ordenarForca(cat.porTipo(t)) }));
  if (id === "arma") return gruposArmas();
  if (id === "belonging") return ordenarGruposForca(porSet(cat.relicsBelonging()));
  if (id === "relic") return ordenarGruposForca(porSet(cat.relicsDemais()));
  if (id === "deco") return ordenarGruposForca(porSet(cat.agrupadoPorSet({ tipo:"Deco" })));
  if (id === "bag12" || id === "bag34") return ordenarGruposForca(porSet(cat.bagsPorPar()[id.slice(3)]));
  if (id === "orn") return ["arma", "roupa", "ambos"].map(a => ({ k:a, nome:ALVO_ORN[a], itens:cat.ornamentos.filter(o => o.alvo === a), orn:true }));
  return [];
}
const qtdBag = id => gruposDaBag(id).reduce((a, g) => a + g.itens.filter(casaBusca).length, 0);
function miniBag(id) { const it = gruposDaBag(id).flatMap(g => g.itens).find(i => i.thumb); return it ? `<img src="${esc(it.thumb)}" alt="">` : `<span>${esc((ABAS.find(a => a.id === id)?.nome || "?")[0])}</span>`; }
function quadrado(it) {
  const eq = ehEquipado(it.id); const rf = (it.refino_ref || 0) + (it.scroll_ref || 0);
  const novo = it._pacote && !["base", "custom", PACOTE_PESQUISA.id, PACOTE_MINIATURAS.id].includes(it._pacote);
  return `<button class="sq ${eq ? "eqp" : ""} ${pin === it.id ? "pin" : ""} ${casaBusca(it) ? (busca ? "hit" : "") : "dim"}" data-sq="${esc(it.id)}" aria-label="${esc(it.nome + (eq ? t("bag.equipadoEm", { slot:NOME_SLOT[eq[0]] }) : ""))}" style="--c:${corItem(it)}">
    ${it.thumb ? `<img src="${esc(it.thumb)}" alt="" loading="lazy">` : `<span class="mono">${esc(SIGLA(it))}</span>`}
    ${rf && !it.thumb ? `<span class="rq">+${rf}</span>` : ""}${ordemGanho() && !eq && estado.sim.slots?.arma ? (g => g >= 0.05 ? `<span class="gn up">+${g >= 999 ? "999" : g >= 10 ? Math.round(g) : g.toFixed(1)}%</span>` : g <= -0.05 ? `<span class="gn dn">${g <= -99 ? "-99" : g <= -10 ? Math.round(g) : g.toFixed(1)}%</span>` : "")(ganhoNaBuild(it)) : ""}${eq ? `<span class="ck" aria-hidden="true">✓</span>` : ""}${novo ? `<span class="nw" aria-hidden="true"></span>` : ""}</button>`;
}
function quadradoOrn(o) {
  const tx = o.thumb ? `<img src="${esc(o.thumb)}" alt="" loading="lazy">` : `<span class="mono">${esc(SIGLA(o))}</span>`;
  return `<button class="sq orn ${pin === "o:" + o.id ? "pin" : ""} ${casaBusca(o) ? (busca ? "hit" : "") : "dim"}" data-ornq="${esc(o.id)}" aria-label="${esc(o.nome)}" style="--c:${o.alvo === "arma" ? COR.arma : o.alvo === "roupa" ? COR.Hat : "#5ce1e6"}">${tx}</button>`;
}
// Grade: linhas de `cols` quadrados, em blocos de 5 como na bag do jogo. Mínimo de BAG_LINHAS_MIN linhas por bag;
// cada categoria completa a sua linha; a última ganha 1 linha vazia (e as que faltarem para o mínimo) (sem gerar centenas de quadrados vazios).
function grade(htmls, cols, minLinhas = 1) {
  const linhas = Math.max(minLinhas, Math.ceil(htmls.length / cols), 1); const n = linhas * cols;
  const cells = [...htmls]; while (cells.length < n) cells.push(`<span class="sq vz" aria-hidden="true"></span>`);
  let h = ""; for (let r = 0; r < n; r += cols) { h += `<div class="brow">`; for (let b = r; b < r + cols; b += 5) h += `<div class="blk">${cells.slice(b, b + 5).join("")}</div>`; h += `</div>`; }
  return `<div class="bgrid">${h}</div>`;
}
const colsBag = () => matchMedia("(max-width:760px)").matches ? BAG_COLS_CELULAR : BAG_COLS;
function pecasOrn() { return ["arma", ...Catalogo.ORDEM_ROUPAS, "Deco"].filter(s => estado.sim.slots?.[s]); }
function topoOrn() {
  const ps = pecasOrn(); if (!ps.length) return `<p class="hint">${t("bag.equipeOrn")}</p>`;
  if (!ps.includes(ornPeca)) ornPeca = sel && ps.includes(sel) ? sel : ps[0];
  const n = Catalogo.SLOT[ornPeca].orn, lst = estado.sim.orn?.[ornPeca] || [];
  if (ornFuro === null || ornFuro >= n) { const v = Array.from({ length:n }, (_, i) => i).find(i => !lst[i]); ornFuro = v ?? 0; }
  const peca = s => { const it = cat.item(estado.sim.slots[s]); return `<button class="sq pc ${s === ornPeca ? "pin" : ""}" data-peca2="${s}" aria-label="${esc(NOME_SLOT[s])}" title="${esc(NOME_SLOT[s])}" style="--c:${corItem(it)}">${it.thumb ? `<img src="${esc(it.thumb)}" alt="">` : `<span class="mono">${esc(SIGLA(it))}</span>`}<span class="rq sm">${(estado.sim.orn?.[s] || []).filter(Boolean).length}/${Catalogo.SLOT[s].orn}</span></button>`; };
  const furo = i => { const o = cat.ornamento(lst[i]); return `<button class="sq fx ${i === ornFuro ? "pin" : ""}" data-furo2="${i}" aria-label="${esc(t("bag.furoN", { n:i + 1, nome:o ? o.nome : t("comum.vazio") }))}">${o ? (o.thumb ? `<img src="${esc(o.thumb)}" alt="">` : `<span class="mono">${esc(SIGLA(o))}</span>`) : `<span class="pl">${i + 1}</span>`}</button>`; };
  return `<div class="ornt"><div class="bcat"><i></i><b>${t("bag.peca")}</b><span class="ln"></span><small>${esc(NOME_SLOT[ornPeca])} · ${ornPeca === "arma" ? "Weapon" : "Wardrobe"}</small></div><div class="pcs">${ps.map(peca).join("")}</div>
    <div class="bcat"><i></i><b>${t("bag.furos")}</b><span class="ln"></span><small>${t("bag.furosDica")}</small></div><div class="pcs">${Array.from({ length:n }, (_, i) => furo(i)).join("")}<button class="lnk" data-act="orn" data-slot-orn="${ornPeca}">${t("bag.maisOpcoes")}</button></div></div>`;
}
function renderBau() {
  if (ui.ativo !== "eq") { $("#bau").innerHTML = ""; if (pin) esconderTip(true); return; }
  const aba = ABAS.find(a => a.id === ui.aba) || ABAS[0]; ui.aba = aba.id;
  const cols = colsCache = colsBag();
  const ativos = calcAtual.sim.setsAtivos;
  let gs = gruposDaBag(aba.id);
  const filtro = ui.filtro && ui.filtro !== "todas" && gs.some(g => g.k === ui.filtro) ? ui.filtro : null;
  if (filtro) gs = gs.filter(g => g.k === filtro);
  if (busca) gs = gs.filter(g => g.itens.some(casaBusca));
  const tabs = `<div class="btabs" role="tablist" aria-label="Bags">${ABAS.map(a => { const q = busca ? qtdBag(a.id) : null; return `<button role="tab" aria-selected="${a.id === aba.id}" class="${a.id === aba.id ? "on" : ""} ${q === 0 ? "off" : ""}" data-aba="${a.id}"><span class="bi">${miniBag(a.id)}</span>${a.nome}${q ? `<small>${q}</small>` : ""}</button>`; }).join("")}</div>`;
  const linhasUsadas = gs.reduce((a, g) => a + Math.max(1, Math.ceil(g.itens.length / cols)), 0) + 1;
  const extra = Math.max(0, BAG_LINHAS_MIN - linhasUsadas);
  const corpo = gs.map((g, gi) => {
    const qs = g.orn ? g.itens.map(quadradoOrn) : g.itens.map(quadrado);
    let info = `${g.itens.length}`;
    if (g.set) { const at = ativos.find(x => x.id === g.set.id); const eqN = g.itens.filter(i => ehEquipado(i.id)).length; info = `<span class="${eqN ? "sv" : ""}">${t("bag.equipadas", { e:eqN, n:g.itens.length })}</span>${at && at.total ? ` · ${t("bag.linhas", { a:at.ativas, t:at.total })}` : ""}`; }
    else if (!g.orn) { const eqN = g.itens.filter(i => ehEquipado(i.id)).length; info = eqN ? `<span class="sv">${t("bag.equipadaN", { n:eqN })}</span> · ${g.itens.length}` : `${g.itens.length}`; }
    return `<section class="bsec"><div class="bcat"><i></i><button data-cat="${esc(g.k)}" title="${t(filtro ? "bag.mostrarTodas" : "bag.mostrarSo")}">${esc(g.nome)}</button><span class="ln"></span><small>${info}</small></div>${grade(qs, cols, gi === gs.length - 1 ? Math.ceil(g.itens.length / cols) + 1 + extra : 1)}</section>`;
  }).join("") || `<div class="vazio"><b>${t("bag.nada")}</b><p>${t(busca ? "bag.nadaBusca" : "bag.nadaCad")}</p></div>`;
  const nItens = gruposDaBag(aba.id).reduce((a, g) => a + g.itens.length, 0);
  $("#bau").innerHTML = `${tabs}
    <div class="bagw" role="tabpanel" aria-label="${esc(aba.nome)}">
      <div class="bagt"><span class="orl" aria-hidden="true"></span><h2>${esc(aba.nome)}</h2><span class="orr" aria-hidden="true"></span>
        ${LP_ABA[aba.id] ? vassBtn(LP_ABA[aba.id], "bb") : ""}<button class="bb" data-act="baghelp" aria-label="${t("comum.ajuda")}">?</button><button class="bb" data-act="bagx" aria-label="${t("bag.fecharFiltro")}">×</button></div>
      <div class="bagb">
        <div class="bord"><label class="busca bs"><span aria-hidden="true">⌕</span><input id="busca" type="search" placeholder="${t("bag.buscar")}" value="${esc(busca)}" aria-label="${t("bag.buscarAria")}"></label>${aba.id !== "orn" ? `<label class="ordsel"><span>${t("bag.ordem")}</span><select data-ordem aria-label="${t("bag.ordem")}"><option value="forca" ${ordemGanho() ? "" : "selected"}>${t("bag.ordForca")}</option><option value="ganho" ${ordemGanho() ? "selected" : ""}>${t("bag.ordGanho")}</option></select></label>` : ""}</div>${ordemGanho() && aba.id !== "orn" ? `<p class="hint gnh">${t(estado.sim.slots?.arma ? "bag.ganhoDica" : "bag.ganhoSemArma")}</p>` : ""}
        ${sel || filtro ? `<p class="para">${[sel ? (abaDoSlot(sel) === aba.id || aba.id === "orn" ? t("bag.escolhendo", { slot:esc(NOME_SLOT[sel]) }) : t("bag.naoVao", { slot:esc(NOME_SLOT[sel]), bag:esc(aba.nome) })) : "", filtro ? t("bag.mostrandoSo", { nome:esc(gs[0]?.nome || filtro) }) : ""].filter(Boolean).join(" · ")} <button class="lnk" data-act="limpasel">${t("bag.verTudo")}</button></p>` : ""}
        ${aba.id === "arma" ? seletorModoArmas() : ""}${aba.id === "orn" ? topoOrn() : ""}${corpo}
      </div>
      <div class="bagf"><small>${t(aba.id === "orn" ? "bag.nOrn" : "bag.nItens", { n:nItens })}</small><button class="cap sm" data-act="print">${t("bag.print")}</button><button class="lnk" data-act="${aba.id === "orn" ? "novoorn" : "novo"}">${t(aba.id === "orn" ? "orn.cadastrar" : "bag.cadItem")}</button><button class="lnk" data-act="pacotes">${t("bag.pacotes")}</button></div>
    </div>`;
  if (pin) mostrarTip(pin, true);
}
