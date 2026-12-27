// ---------- Option Switch Runes (arma) e [Addition] (roupas) no cartão do item ----------
// Mesmo jeito do Sealed Extension: cada linha é uma cápsula no texto do jogo; tocar abre o editor (opção, grau, valor).
// Runas: "[Medium][0 grade] Damage increases by 30% on Critical Hit" logo depois das linhas vermelhas da arma.
// [Addition]: 2 linhas laranja depois das [Chi Kung]; sorteadas no refino (entre +10 e +13) e trocadas com item de cash.
let lnEd = null, lnBusca = "";   // { campo:"runas"|"adicao", slot, i }
const LN_CFG = {
  runas:{ max:() => Motor3.RUNA_MAX, grau:true, titulo:"Option Switch Runes", pad:{ opt:"crit_dmg", grade:"medium", val:30 } },
  adicao:{ max:() => Motor3.ADICAO_MAX, grau:false, titulo:"[Addition]", pad:{ opt:"life_pct", val:10 }, pad2:{ opt:"res_body", val:70 } },
};
const lnLinhas = (campo, slot) => estado.sim[campo]?.[slot]?.lines || [];
// Texto do jogo da linha: a chave de efeito no formato do tooltip (‰ vira o valor em % antes do texto).
const lnTexto = l => { const o = Motor3.OPCOES[l.opt]; if (!o) return ""; const v = (+l.val || 0) * o.fator; return gLinha(o.chave, v) || `${o.en} ${fmt(l.val, 2)}${o.unid}`; };
const lnRotulo = (campo, l) => campo === "runas" ? `${l.grade ? `[${SL_GRAU_NOME[l.grade]}]` : "[?]"}[${l.nivel || 0} grade]` : "[Addition]";
function lnMudar(campo, slot, fn) { estado.sim[campo] ||= {}; const sd = estado.sim[campo][slot] ||= { lines:[] }; sd.lines ||= []; fn(sd);
  if (!sd.lines.length) { delete estado.sim[campo][slot]; if (!Object.keys(estado.sim[campo]).length) delete estado.sim[campo]; }
  Motor3.sanearLinhas(estado.sim, cat); salvar(); render(); return true; }
// Bloco do cartão. Só leitura: linhas da build no slot (nada quando vazio). Editando: cápsulas + "+" para as vagas.
function linhasHTML(campo, it, slotEq, edita) {
  const C = LN_CFG[campo]; const ok = campo === "runas" ? it.tipo === "arma" : Catalogo.ORDEM_ROUPAS.includes(it.tipo); if (!ok) return "";
  if (slotEq && !(campo === "runas" ? Motor3.temRunas(slotEq) : Motor3.temAdicao(slotEq))) return "";
  const ls = slotEq ? lnLinhas(campo, slotEq) : [], cls = campo === "runas" ? "lnr" : "lna";
  if (!edita) return ls.length ? `<ul class="gcl ${cls}">${ls.map(l => `<li><span class="lnl">${esc(lnRotulo(campo, l))}</span> ${esc(lnTexto(l))}</li>`).join("")}</ul>` : "";
  const mx = C.max();
  const caps = Array.from({ length:mx }, (_, i) => { const l = ls[i]; const on = !!lnEd && lnEd.campo === campo && lnEd.slot === slotEq && lnEd.i === i;
    if (!l) return i === ls.length ? `<button class="lnc vz" data-lncap="${campo}" data-slot="${slotEq}" data-i="${i}">${esc(campo === "runas" ? t("ln.addRuna") : t("ln.addAdicao"))}</button>` : "";
    return `<button class="lnc ${on ? "on" : ""}" data-lncap="${campo}" data-slot="${slotEq}" data-i="${i}" aria-pressed="${on}" aria-label="${esc(t("ln.editar") + ": " + lnRotulo(campo, l) + " " + lnTexto(l))}"><span class="lnl">${esc(lnRotulo(campo, l))}</span> <span class="lnt">${esc(lnTexto(l))}</span></button>`; }).join("");
  const ed = lnEd && lnEd.campo === campo && lnEd.slot === slotEq && ls[lnEd.i] ? lnEditor(campo, slotEq, lnEd.i, ls[lnEd.i]) : "";
  const cab = campo === "runas" ? `<p class="lnh">Option Switch Runes <span>(${ls.length}/${mx})</span></p>` : "";
  return `<div class="lnb ${cls}" role="group" aria-label="${esc(C.titulo)}">${cab}<div class="lncs">${caps}</div>${ed}</div>`;
}
function lnEditor(campo, slot, i, l) {
  const C = LN_CFG[campo], o = Motor3.OPCOES[l.opt], q = semAcento(lnBusca);
  const un = x => x.unid === "‰" ? " (‰)" : x.unid === "" ? " (+)" : " (%)";
  // Runas: só as opções vistas nos prints. [Addition]: a opção da outra linha fica de fora (não pode repetir).
  const outra = campo === "adicao" ? lnLinhas(campo, slot).filter((_, j) => j !== i).map(x => x.opt) : [];
  const base = campo === "runas" ? Motor3.RUNA_OPCOES : Motor3.OPCOES_LISTA;
  const todas = base.map(id => Motor3.OPCOES[id]).filter(x => !outra.includes(x.id) && (!q || x.id === l.opt || semAcento(x.en + " " + efNome(x.chave)).includes(q)));
  // [Addition]: 1º grupo = opções que o jogo sorteia para esta linha (lista do fórum); runas: opções já vistas em prints.
  const vistas = campo === "adicao" ? (Motor3.ADICAO_OPCOES[i] || Object.keys(Motor3.ADICAO_VISTO)) : Motor3.RUNA_OPCOES;
  const opt = x => `<option value="${x.id}" ${x.id === l.opt ? "selected" : ""}>${esc(x.en + un(x))}</option>`;
  const g1 = todas.filter(x => vistas.includes(x.id)), g2 = todas.filter(x => !vistas.includes(x.id));
  const grupos = `${g1.length ? `<optgroup label="${esc(t(campo === "adicao" && Motor3.ADICAO_OPCOES[i] ? "ln.daLinha" : "ln.vistas", { n:i + 1 }))}">${g1.map(opt).join("")}</optgroup>` : ""}${g2.length ? `<optgroup label="${esc(t("ln.outras"))}">${g2.map(opt).join("")}</optgroup>` : ""}`;
  const graus = C.grau ? `<div class="slg" role="group" aria-label="${t("sl.grau")}">${Motor3.SELADO_GRAUS.map(g => `<button data-lngrau="${g}" aria-pressed="${l.grade === g}" class="${l.grade === g ? "on" : ""}" style="--g:${SL_GRAU_COR[g]}">${SL_GRAU_NOME[g]}</button>`).join("")}</div>` : "";
  const nota = campo === "adicao" ? t("ln.notaAdicao") : t("ln.notaRuna");
  const nivel = C.grau ? `<label class="slv lnnv"><span>${t("ln.nivel")}</span><select data-lnnivel data-fk="lnnivel" aria-label="${esc(t("ln.nivel"))}">${Array.from({ length:Motor3.RUNA_NIVEL_MAX + 1 }, (_, n) => `<option value="${n}" ${n === (l.nivel || 0) ? "selected" : ""}>${n}</option>`).join("")}</select></label>` : "";
  return `<div class="sled lned" role="group" aria-label="${esc(C.titulo + " " + (i + 1))}">
    <div class="sledh"><b>${esc(C.titulo)} ${i + 1}/${C.max()}</b><small>${esc(nota)}</small><button class="x sm" data-lnact="fechar" aria-label="${t("comum.fechar")}">×</button></div>
    <label class="busca bs"><span aria-hidden="true">⌕</span><input type="search" data-lnbusca data-fk="lnbusca" value="${esc(lnBusca)}" placeholder="${t("sl.buscar")}" aria-label="${t("sl.buscar")}"></label>
    <select class="slsel" data-lnopt data-fk="lnopt" aria-label="${t("sl.opcao")}">${grupos}</select>${graus}
    <div class="slrow">${nivel}<label class="slv"><span>${t("sl.valor")}</span><input type="text" inputmode="decimal" autocomplete="off" data-lnval data-fk="lnval" value="${esc(I18n.fmtCampo(l.val))}" aria-label="${esc(t("sl.valor"))}"><em>${o.unid}</em></label>
      <button class="cap ghost sm" data-lnact="remover">${t("comum.remover")}</button></div></div>`;
}
// Valor sugerido ao escolher opção/grau: o visto no jogo; senão o padrão da opção.
const lnSugestao = (campo, l) => campo === "runas" ? (Motor3.RUNA_CONHECIDO[l.opt + "|" + l.grade] ?? Motor3.OPCOES[l.opt].pad) : (Motor3.ADICAO_VISTO[l.opt] ?? Motor3.OPCOES[l.opt].pad);
function lnClick(tg) {
  const c = tg.closest("[data-lncap]");
  if (c) { const campo = c.dataset.lncap, slot = c.dataset.slot, i = +c.dataset.i, ls = lnLinhas(campo, slot);
    if (i >= ls.length) { if (ls.length >= LN_CFG[campo].max()) return true; lnEd = { campo, slot, i:ls.length }; lnBusca = ""; const C = LN_CFG[campo]; return lnMudar(campo, slot, sd => { let nv = { ...(ls.length === 1 && C.pad2 ? C.pad2 : C.pad) };
      if (campo === "adicao" && sd.lines.some(x => x.opt === nv.opt)) { const id = (Motor3.ADICAO_OPCOES[sd.lines.length] || Motor3.OPCOES_LISTA).find(o => !sd.lines.some(x => x.opt === o)); nv = { opt:id, val:lnSugestao(campo, { opt:id }) }; }
      sd.lines.push(nv); }); }
    lnEd = lnEd && lnEd.campo === campo && lnEd.slot === slot && lnEd.i === i ? null : { campo, slot, i }; lnBusca = ""; render(); return true; }
  const g = tg.closest("[data-lngrau]");
  if (g && lnEd) { const { campo, slot, i } = lnEd; return lnMudar(campo, slot, sd => { const l = sd.lines[i]; if (l) { l.grade = g.dataset.lngrau; const k = Motor3.RUNA_CONHECIDO[l.opt + "|" + l.grade]; if (k !== undefined && !l.nivel) l.val = k; } }); }
  const a = tg.closest("[data-lnact]")?.dataset.lnact;
  if (a && lnEd) { const { campo, slot, i } = lnEd;
    if (a === "fechar") { lnEd = null; render(); return true; }
    if (a === "remover") { lnEd = null; return lnMudar(campo, slot, sd => sd.lines.splice(i, 1)); } }
  return false;
}
function lnChange(el) {
  const d = el.dataset || {}; if (!lnEd) return false;
  const { campo, slot, i } = lnEd;
  if (d.lnopt !== undefined) { const v = el.value; return lnMudar(campo, slot, sd => { const l = sd.lines[i]; if (l && l.opt !== v && Motor3.OPCOES[v]) { l.opt = v; if (!l.nivel) l.val = lnSugestao(campo, l); } }); }
  if (d.lnnivel !== undefined) { const n = +el.value; return lnMudar(campo, slot, sd => { const l = sd.lines[i]; if (l) l.nivel = n; }); }
  if (d.lnval !== undefined) { const n = Motor3.lerNumero(el.value), l = lnLinhas(campo, slot)[i]; if (!l) return true;
    const o = Motor3.OPCOES[l.opt]; if (!Number.isFinite(n) || n < 0) { toast(t("sl.valorInv")); render(); return true; }
    if (n > o.cap) toast(t("sl.valorMax", { nome:o.en, v:slVal(o, o.cap) }));
    return lnMudar(campo, slot, sd => { sd.lines[i].val = Math.min(o.cap, n); }); }
  return false;
}
