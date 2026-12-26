function painelYY(B, A) {
  const S = B.S || {}; const g = k => S[k] || 0; const pct = g("ResPct"); const com = estado.sim.comrade?.Res || [0, 0, 0, 0];
  const campos = RES.map((r, i) => `<label class="comf"><span>${r} Resistance</span><input type="text" inputmode="numeric" autocomplete="off" data-fk="com-${i}" data-com="${i}" value="${fmt(com[i] ?? 0)}" aria-label="${t("yy.pontosAria", { r })}"></label>`).join("");
  const linhas = RES.map((r, i) => { const itens = g("Res") + g(r + "Res");
    return `<tr><th class="yyn">${r}</th><td>${fmt(com[i] ?? 0)}</td><td>${fmt(itens)}</td><td>${fmtP(pct)}%</td><td class="yyf"><b>${fmt(B.r[r])}</b>${A ? dC(A.r[r], B.r[r]) : ""}</td></tr>`; }).join("");
  const fp = (B.fontes || []).filter(f => f.ef?.ResPct).map(f => `<li><span>${esc(origemTxt(f))}</span><b>+${fmtP(f.ef.ResPct)}%</b></li>`).join("");
  const fr = (B.fontes || []).filter(f => f.ef?.Res || RES.some(r => f.ef?.[r + "Res"])).sort((x, y) => (y.ef.Res || 0) - (x.ef.Res || 0))
    .map(f => `<li><span>${esc(origemTxt(f))}</span><b>${f.ef.Res ? "+" + fmt(f.ef.Res) : RES.filter(r => f.ef[r + "Res"]).map(r => `${r} +${fmt(f.ef[r + "Res"])}`).join(" · ")}</b></li>`).join("");
  const corpo = `<div class="comg"><p class="clbl"><b>${t("yy.pontos")}</b><small>${t("yy.ver")}</small></p><div class="com4">${campos}</div></div>
    <h5>${t("yy.resultado")} <small>${t("yy.soLeitura")}</small></h5>
    <div class="etab"><table class="yyt"><thead><tr><th></th><th>Comrade</th><th>${t("yy.itens")}</th><th>${t("yy.bonus")}</th><th>${t("yy.final")}</th></tr></thead><tbody>${linhas}</tbody></table></div>
    <p class="form">${t("yy.form", { p:fmtP(pct) })}</p>
    <div class="yyfon"><details class="fdet"><summary>${t("yy.bonusPct", { p:fmtP(pct) })}</summary>${fp ? `<ul class="fon">${fp}</ul>` : `<p class="hint">${t("yy.nenhumaPct")}</p>`}</details>
    <details class="fdet"><summary>${t("yy.allRes", { v:fmt(g("Res")) })}</summary><ul class="fon">${fr || `<li><span>${t("yy.nenhuma")}</span></li>`}</ul></details></div>`;
  return { corpo };
}
function renderEquip(B, A) {
  if (!PAINEL_IDS.includes(ui.ativo) && ui.ativo !== null) ui.ativo = "eq";
  const at = ui.ativo; const novo = at !== painelAnterior; painelAnterior = at;
  $("#rail").innerHTML = PAINEIS.map(([id, nome, dica]) => `<button class="vtab ${at === id ? "on" : ""}" data-pn="${id}" aria-pressed="${at === id}" aria-controls="stage" title="${esc(t(dica))}"><span>${nome}</span></button>`).join("");
  const sets = B.setsAtivos.length ? `<div class="sets">${B.setsAtivos.map(x => `<span class="pill ${x.ativas >= x.total ? "full" : ""}">${esc(nomeD(x.nome))} · ${x.ativas}/${x.total}</span>`).join("")}</div>` : "";
  let corpo = "";
  if (at && at !== "eq") {
    const c = { ref:painelRef, orn:painelOrn, elx:() => painelElx(B), yy:() => painelYY(B, A) }[at]();
    const [, nome, dica] = PAINEIS.find(p => p[0] === at);
    corpo = `<div class="stg ${novo ? "entra" : ""}" data-p="${at}"><div class="stgh"><b>${nome}</b><small>${esc(t(dica))}</small>${LP_PAINEL[at] ? vassBtn(LP_PAINEL[at], "sm") : ""}<button class="x sm" data-pn="${at}" aria-label="${t("pn.fechar", { nome })}">×</button></div><div class="stgb">${c.corpo}</div></div>`;
  } else if (!at) {
    corpo = `<div class="stg vazio0 ${novo ? "entra" : ""}"><i class="dia"></i><b>${t("pn.escolha")}</b><p>${t("pn.escolhaTxt")}</p><div class="row">${PAINEIS.map(([id, nome]) => `<button class="cap ghost sm" data-pn="${id}">${nome}</button>`).join("")}</div>${sets}</div>`;
  }
  $("#equip").innerHTML = `${sel ? detalheHTML() : ""}${corpo}`;
  const bc = $("#bauCol"); bc.hidden = at !== "eq"; bc.classList.toggle("entra", at === "eq" && novo);
  $("#setsEq").innerHTML = at === "eq" ? sets : "";
}
function abrirPainel(id, alternar) {
  ui.ativo = alternar && ui.ativo === id ? null : id; if (ui.ativo !== "orn") ornAlvo = null;
  if (ehCelular()) ui.view = "painel";
  salvar(); render();
  setTimeout(() => { const st = $("#stage"); if (!st) return; const r = st.getBoundingClientRect(); if (r.top < 0 || r.top > innerHeight * 0.6) st.scrollIntoView({ block:"start", behavior:"smooth" }); if (st.scrollTop) st.scrollTop = 0; }, 0);
}
function detalheHTML() {
  const it = sel && cat.item(estado.sim.slots?.[sel]);
  if (!sel) return `<div class="card det mini"><p class="hint">${t("det.toque")}</p></div>`;
  // Item equipado: o cartão abre flutuando ao lado do slot (#eqpop, como o tooltip do jogo), não nos painéis.
  if (it) return "";
  return `<div class="card det mini"><div class="dh"><span class="ic sm" style="--c:#3a3d44">+</span><div><small>${esc(NOME_SLOT[sel])}</small><b>${t("det.vazio")}</b></div><button class="x sm" data-act="limpasel" aria-label="${t("comum.fechar")}">×</button></div><p class="hint">${t("det.escolha")}</p></div>`;
}

