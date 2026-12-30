// ---------- Enviar ao projeto: só os itens que este navegador cadastrou (pacote "custom") ----------
const ENVIO_THUMB_MAX = 200 * 1024, ENVIO_MAX = 3 * 1024 * 1024;
let dlP = null; const getDownloads = () => (dlP ||= (window.claude?.use ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null)));
function pacoteEnvio() {
  const P = meuPacote(); const d = new Date(), dia = d.toISOString().slice(0, 10);
  const out = Catalogo.novoPacote("contrib-" + dia.replace(/-/g, "") + "-" + Math.random().toString(36).slice(2, 6), "Contribution " + dia, { depende:["base"], versao:dia, descricao:"Items registered by a helper in the calculator (Send to the project)." });
  let semThumb = 0;
  const lim = r => { const x = clone(r); if (x.thumb && x.thumb.length > ENVIO_THUMB_MAX) { delete x.thumb; semThumb++; } return x; };
  for (const k of ["itens", "ornamentos", "epithets"]) if (P[k]?.length) out[k] = P[k].map(lim);
  if (P.sets && Object.keys(P.sets).length) out.sets = clone(P.sets);
  if (P.tipos_arma?.length) out.tipos_arma = clone(P.tipos_arma);
  const n = { itens:(out.itens || []).filter(x => !x._mesclar).length, fotos:(out.itens || []).filter(x => x._mesclar && x.thumb).length + (out.ornamentos || []).filter(x => x._mesclar && x.thumb).length, orn:(out.ornamentos || []).filter(x => !x._mesclar).length, ep:(out.epithets || []).length, sets:Object.keys(out.sets || {}).length };
  const texto = Catalogo.exportarPacote(out, false);
  return { out, texto, n, total:n.itens + n.orn + n.ep + n.fotos, semThumb, bytes:new Blob([texto]).size };
}
function modalEnvio(doLote) {
  const pk = pacoteEnvio(), grande = pk.bytes > ENVIO_MAX;
  const resumo = t("pl.envResumo", { i:pk.n.itens, o:pk.n.orn, e:pk.n.ep, f:pk.n.fotos, s:pk.n.sets, kb:kb(pk.bytes) });
  const m = abrir(`${cab(t("pl.envTit"))}<p class="hint"><b>${t("pl.envPasso")}</b> ${t("pl.envHint")}</p>
    ${pk.total ? `<p class="lres">${esc(resumo)}</p>${pk.semThumb ? `<p class="erro">${t("pl.envSemThumb", { n:pk.semThumb })}</p>` : ""}${grande ? `<p class="erro">${t("pl.envGrande", { max:kb(ENVIO_MAX) })}</p>` : `<textarea id="ptxt" rows="4" readonly aria-label="${esc(t("pl.envTit"))}"></textarea>`}`
      : `<p class="erro">${t("pl.envNada")}</p>`}
    <div class="bar">${doLote ? `<button class="cap ghost" id="evolta">${t("pl.voltar")}</button>` : ""}${pk.total && !grande ? `<button class="cap ghost" id="edl" hidden>${t("pl.baixar")}</button><button class="cap" id="ecop">${t("comum.copiar")}</button>` : `<button class="cap" data-fechar>${t("comum.fechar")}</button>`}</div>`);
  const ta = $("#ptxt"); if (ta) ta.value = pk.texto;
  if (pk.total && !grande) getDownloads().then(dl => { const b = $("#edl"); if (b && dl) b.hidden = false; });
  m.onclick = async e => {
    if (e.target.closest("[data-fechar]")) return fechar();
    if (e.target.closest("#evolta")) return modalLote();
    if (e.target.closest("#ecop")) return copiar(pk.texto);
    if (e.target.closest("#edl")) { const dl = await getDownloads(); if (!dl) return toast(t("pl.baixarFalhou"));
      try { await dl.save({ filename:pk.out.id + ".json", data:pk.texto }); toast(t("pl.baixado")); }
      catch (err) { if (err?.code !== "declined") toast(t("pl.baixarFalhou")); } }
  };
}
document.addEventListener("paste", e => {
  if (e.target.closest?.("input, textarea")) return;
  const fs = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith("image/")); if (!fs.length) return;
  e.preventDefault();
  if (!$("#veu").hidden && $("#modal").dataset.m === "contrib") return ctbAdicionar(fs);   // "Enviar itens" aberto: o print vai para o envio
  adicionarAoLote(fs);
});

function modalPacotes() {
  const m = abrir(`${cab(t("pk.titulo"))}<p class="hint">${t("pk.hint")}</p>
    <div class="plist">${cat.pacotes.map(p => `<div class="prow"><div><b>${esc(nomePacote(p))}</b><small>${esc(p.id)} · ${t("pk.versao", { v:esc(p.versao || "?") })}</small></div>${p.id !== "base" && !PACOTES_FIXOS().some(f => f.id === p.id) ? `<button class="cap ghost sm" data-exp="${esc(p.id)}">${t("comum.copiar")}</button>${p.id !== "custom" ? `<button class="cap ghost sm" data-rmp="${esc(p.id)}">${t("comum.remover")}</button>` : ""}` : `<span class="tag">${t("pk.fixo")}</span>`}</div>`).join("")}</div>
    ${cat.erros.length ? `<p class="erro">${esc(cat.erros.map(e => e.pacote + ": " + (e.erros?.[0]?.msg || "")).join(" · "))}</p>` : ""}
    <h4>${t("pk.adicionar")}</h4><textarea id="ptxt" rows="7" placeholder='{"formato":"calc9d-pacote","id":"evento-...","versao":"2026.12.24", ...}'></textarea><p class="erro" id="perr" hidden></p>
    <div class="bar"><button class="cap" id="padd">${t("pk.add")}</button></div>`);
  m.onclick = async e => {
    if (e.target.closest("[data-fechar]")) return fechar();
    const ex = e.target.closest("[data-exp]"); if (ex) { const p = estado.pacotes.find(x => x.id === ex.dataset.exp); copiar(Catalogo.exportarPacote(p)); }
    const rm = e.target.closest("[data-rmp]"); if (rm) { estado.pacotes = estado.pacotes.filter(x => x.id !== rm.dataset.rmp); recarregarCatalogo(); salvar(); render(); modalPacotes(); }
    if (e.target.id === "padd") {
      const r = Catalogo.lerPacoteTexto($("#ptxt").value);
      if (!r.ok) { $("#perr").hidden = false; $("#perr").textContent = errosTxt(r, "pk.erroLer"); return; }
      if (r.pacote.id === "base") { $("#perr").hidden = false; $("#perr").textContent = t("pk.base"); return; }
      estado.pacotes = estado.pacotes.filter(x => x.id !== r.pacote.id); estado.pacotes.push(r.pacote); recarregarCatalogo(); salvar(); render(); modalPacotes(); toast(t("pk.ok"));
    }
  };
}

function modalExtras() {
  const s = estado.sim; const pet = cat.pet(s.guardian?.pet) || { id:"none" };
  const skills = pet.id === "none" ? [] : [...(pet.propria ? [{ id:"propria", nome:pet.propria.nome, ef:pet.propria.ef }] : []), ...(!pet.semComuns && pet.rank >= 4 ? cat.pet_comuns : [])];
  const gs = s.guardian?.skills || [];
  const m = abrir(`${cab(t("bg.titulo"))}<p class="hint">${t("bg.hint")}</p>
    <h4>Guardian</h4><p class="hint">${t("bg.pet")}</p><select id="pet" aria-label="Guardian"><option value="none">${t("comum.nenhum")}</option>${cat.pets.filter(p => p.id !== "none").map(p => `<option value="${p.id}" ${p.id === pet.id ? "selected" : ""}>${esc(p.nome)} · Rank ${p.rank}</option>`).join("")}</select>
    <div class="checks">${skills.map(k => `<label><input type="checkbox" data-sk="${k.id}" ${gs.includes(k.id) ? "checked" : ""}><span><b>${esc(k.nome)}</b><small>${esc(descEf(k.ef))}</small></span></label>`).join("")}</div>
    <h4>Band</h4><div class="band">${cat.band.map(b => `<label><span>${esc(b.nome)}<small>${esc(t("bg.porNivel", { ef:descEf(b.ef) }))}</small></span><select data-band="${b.id}">${[0,1,2,3,4,5].map(n => `<option ${(s.band?.[b.id] || 0) === n ? "selected" : ""}>${n}</option>`).join("")}</select></label>`).join("")}</div>
    <div class="bar"><button class="cap" data-fechar>${t("comum.pronto")}</button></div>`, "wide");
  m.onclick = e => { if (e.target.closest("[data-fechar]")) fechar(); };
  m.onchange = e => {
    const t = e.target;
    if (t.id === "pet") { s.guardian = { pet:t.value, skills:[] }; salvar(); render(); return modalExtras(); }
    else if (t.dataset.sk) { let k = s.guardian.skills || []; k = t.checked ? [...k, t.dataset.sk] : k.filter(x => x !== t.dataset.sk); if (k.length > 2) { const tira = k.shift(); const cb = m.querySelector(`[data-sk="${tira}"]`); if (cb) cb.checked = false; } s.guardian.skills = k; }
    else if (t.dataset.band) { s.band ||= {}; s.band[t.dataset.band] = +t.value; }
    salvar(); render();
  };
}

function modalTexto(modo) {
  const tc = telaC(); const txt = Catalogo.exportarEstado({ ...estado, ...(tc ? { telaC:tc } : {}) });
  const m = abrir(`${cab(t(modo === "exp" ? "tx.exportar" : "tx.importar"))}<p class="hint">${t(modo === "exp" ? "tx.hintExp" : "tx.hintImp")}</p>
    <textarea id="txt" rows="8" ${modo === "exp" ? "readonly" : ""}></textarea><p class="erro" id="terr" hidden></p>
    <div class="bar">${modo === "exp" ? `<button class="cap" id="copiar">${t("comum.copiar")}</button>` : `<button class="cap ghost" id="arqBtn">${t("tx.arquivo")}</button><button class="cap" id="carregar">${t("tx.carregar")}</button>`}</div>`);
  if (modo === "exp") $("#txt").value = txt;
  m.onclick = e => {
    if (e.target.closest("[data-fechar]")) return fechar();
    if (e.target.id === "copiar") copiar(txt);
    if (e.target.id === "arqBtn") $("#arq").click();
    if (e.target.id === "carregar") importar($("#txt").value);
  };
}
function importar(texto) {
  const r = Catalogo.importarTexto(texto);
  if (!r.ok) { const el = $("#terr"); if (el) { el.hidden = false; el.textContent = errosTxt(r, "tx.erroCab"); } else toast(t("tx.erroLer")); return; }
  const temNivel = b => b && b.nivel !== undefined && b.nivel !== null && b.nivel !== "";
  let avisos = [], avisoTC = false;
  if (r.tipo === "pacote") { estado.pacotes = estado.pacotes.filter(x => x.id !== r.pacote.id); estado.pacotes.push(r.pacote); }
  else if (r.tipo === "estado") {
    const { telaC:tc, ...resto } = r.estado;
    estado = { ...estado, ...resto, pacotes:resto.pacotes?.length ? resto.pacotes : estado.pacotes };
    // A Tela C pertence à build importada: sem Tela C no texto, a calibragem local (de outra build) é limpa.
    const tc2 = tc ? Motor3.sanearTelaC(tc) : null;
    if (tc2) gravarTelaC(tc2, true); else if (telaC()) { LS.set("telac", null); avisoTC = true; }
    if (temNivel(resto.sim)) LS.set("nivelOk", true);
  }
  else if (r.build) { estado.sim = r.build; if (temNivel(r.build)) LS.set("nivelOk", true); }
  recarregarCatalogo();
  // Saneamento único (mesma função do carregamento): limites de elixir, Chi, nível, Comrade, Band, refino e scroll.
  for (const k of ["atual", "sim"]) { const x = Motor3.sanearBuild(Catalogo.migrarBuild(estado[k]) || BUILD_INICIAL, cat); estado[k] = x.build; if (k === "sim") avisos = x.avisos; }
  cxSel = cxPend = cxMenu = null;
  salvar(); fechar(); render(); toast((avisos.length ? t("tx.ajustados", { n:avisos.length }) : t("tx.carregado")) + (avisoTC ? t("tx.tcLimpa") : ""), avisoTC ? 6000 : undefined);
}

function menuMais() {
  const m = abrir(`${cab(t("mn.titulo"))}<div class="menu">
    <button data-m="link"><b>${t("mn.link")}</b><small>${t("mn.linkTxt")}</small></button>
    <button data-m="stats"><b>${t("mn.stats")}</b><small>${t("mn.statsTxt")}</small></button>
    <button data-m="fixar"><b>${t("mn.fixar")}</b><small>${t("mn.fixarTxt")}</small></button>
    <button data-m="extras"><b>${t("bg.titulo")}</b><small>${t("mn.extrasTxt")}</small></button><button data-m="elx"><b>Chi &amp; Elixirs</b><small>${t("mn.elxTxt")}</small></button><button data-m="yy"><b>YYSB Comrade</b><small>${t("mn.yyTxt")}</small></button>
    <button data-m="pacotes"><b>${t("pk.titulo")}</b><small>${t("mn.pacotesTxt")}</small></button>
    <button data-m="contrib"><b>${t("ct.titulo")}</b><small>${t("ct.menuTxt")}</small></button>
    <button data-m="envio"><b>${t("pl.envTit")}</b><small>${t("pl.envCurto")}</small></button>
    ${typeof PWA !== "undefined" && PWA.instalar ? `<button data-m="instalar"><b>${t("pwa.instalar")}</b><small>${t("pwa.instalarTxt")}</small></button>` : ""}
    <div class="mnel"><b>${t("mn.yin6")}</b><small>${t("mn.yin6Txt")}</small><div class="mnelb">${[["yin_pct","Yin"],["yang_pct","Yang"],["soul_pct","Soul"],["body_pct","Body"]].map(([o, n]) => `<button data-m="yin6" data-opt="${o}">${n}</button>`).join("")}</div></div>
    <button data-m="exp"><b>${t("tx.exportar")}</b></button><button data-m="imp"><b>${t("tx.importar")}</b></button>
    <button data-m="zerar"><b>${t("mn.zerar")}</b><small>${t("mn.zerarTxt")}</small></button></div>`);
  m.onclick = e => {
    if (e.target.closest("[data-fechar]")) return fechar();
    const b = e.target.closest("[data-m]")?.dataset.m; if (!b) return;
    if (b === "fixar") { const c = e.target.closest("[data-m]"); if (!c.dataset.ok) { c.dataset.ok = 1; c.querySelector("small").textContent = t("comum.confirmar"); c.classList.add("warn"); return; } estado.sim = sanear(estado.sim); estado.atual = clone(estado.sim); salvar(); fechar(); render(); toast(t("mn.fixado")); }
    if (b === "link") { fechar(); return copiarLinkBuild(); }
    if (b === "stats") { fechar(); return copiar(statsEmTexto()); }
    if (b === "elx" || b === "yy") { fechar(); return abrirPainel(b); }
    if (b === "yin6") { const n = aplicarYin6(e.target.closest("[data-m]").dataset.opt || "yin_pct"); fechar(); toast(n ? t("mn.yin6Feito", { n }) : t("mn.yin6Nada"), 5000); return; }
    if (b === "envio") return modalEnvio();
    if (b === "contrib") return modalContrib("enviar", { recomecar:true });
    if (b === "instalar") { fechar(); return pwaInstalar(); }
    if (b === "extras") modalExtras(); if (b === "pacotes") modalPacotes(); if (b === "exp") modalTexto("exp"); if (b === "imp") modalTexto("imp");
    if (b === "zerar") { const c = e.target.closest("[data-m]"); if (!c.dataset.ok) { c.dataset.ok = 1; c.querySelector("small").textContent = t("comum.confirmar"); c.classList.add("warn"); return; } estado.atual = clone(BUILD_INICIAL); estado.sim = clone(BUILD_INICIAL); LS.set("telac", null); LS.set("nivelOk", false); cxSel = cxPend = cxMenu = null; sel = null; salvar(); fechar(); render(); toast(t("mn.zerado")); }
  };
}

// Atalho global: 6× [Highest] Yin Damage 7% em todo relic/belonging equipado cujo máximo é 6. Retorna quantos itens mudaram.
function aplicarYin6(opt = "yin_pct") {
  const alvos = ["Belonging1", "Belonging2", ...RELICS].filter(s => estado.sim.slots?.[s] && Motor3.seladoMax(estado.sim, cat, s) === 6);
  if (!alvos.length) return 0;
  estado.sim.sealed ||= {};
  for (const s of alvos) { const mx = estado.sim.sealed[s]?.max; estado.sim.sealed[s] = { ...(mx !== undefined ? { max:mx } : {}), lines:Array.from({ length:6 }, () => ({ opt, grade:"highest", val:7 })) }; }
  Motor3.sanearSelado(estado.sim, cat); slEd = null; salvar(); render(); return alvos.length;
}

