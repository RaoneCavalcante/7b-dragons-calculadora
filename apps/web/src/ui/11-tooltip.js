// ---------- Tooltip no estilo do jogo ----------
const LIN_TIP = [["Life","Life"],["Vital","Vital"],["Dmg","Damage"],["AR","Attack Rate"],["Def","Defense"],["Dodge","Dodge"],["CKDmg","CK Dmg"],["CKAR","CK Atk Rate"],["CKDef","CK Defense"],["CKDodge","CK Dodge"],["Crit","Crit Rate","%"],["CritDmg","Crit Damage","%"],["WD","Weapon Dmg","%"],["Yin","Resist"]];
function difTip(rb) {
  const a = calcAtual.sim.r;
  const ls = LIN_TIP.map(([k, n, s = ""]) => { const d = (rb[k] || 0) - (a[k] || 0); if (Math.abs(d) < 0.005) return ""; return `<li class="${d > 0 ? "up" : "dn"}"><span>${n}</span><b>${d > 0 ? "▲" : "▼"} ${s ? fmtP(Math.abs(d)) + "%" : fmt(Math.abs(d))}</b></li>`; }).filter(Boolean);
  // Bônus de combate (Yin Damage % das beads etc.): mostrados à parte, porque não mudam a janela C.
  const ca = a.combate || {}, cb = rb.combate || {};
  const lc = Motor3.COMBATE_CHAVES.map(k => { const d = (cb[k] || 0) - (ca[k] || 0); if (Math.abs(d) < 0.005) return ""; return `<li class="${d > 0 ? "up" : "dn"}"><span>${esc(efNome(k).replace(/\s*\(.*\)\s*$/, "").replace(/\s*%$/, ""))}</span><b>${d > 0 ? "▲" : "▼"} ${fmtP(Math.abs(d))}%</b></li>`; }).filter(Boolean);
  if (lc.length) ls.push(`<li class="tsub">${t("tip.combate")}</li>`, ...lc);
  return ls.length ? `<ul class="tdif">${ls.join("")}</ul>` : `<p class="tno">${t("tip.semMudanca")}</p>`;
}
const efLista = ef => Object.entries(ef || {}).map(([k, v]) => `<li><span>${esc(efNome(k))}</span><b>${v > 0 ? "+" : ""}${fmt(v, 2)}</b></li>`).join("");
function tipItem(it) {
  const eq = ehEquipado(it.id); const slot = alvoPara(it);
  let dif = "";
  const cheio = !slot && !eq && Motor3.escolherSlot(estado.sim, cat, it.id, sel).motivo === "cheio";
  if (slot && !(eq && eq[0] === slot)) { const tr = Motor3.simularTroca(estado.sim, cat, baseAtual(), slot, it.id); if (tr.ok) dif = `<div class="tcmp"><h5>${t("tip.seEquipar", { slot:esc(NOME_SLOT[slot]) })}</h5>${difTip(tr.r)}</div>`; }
  // Todos os slots ocupados: prévia de trocar pelo(s) mais fraco(s) já equipado(s), com botão para equipar no lugar dele.
  let trocas = "";
  if (cheio) {
    const sl = estado.sim.slots || {};
    const alvos = Motor3.slotsDoItem(cat, it.id).filter(s => sl[s] && cat.item(sl[s]))
      .sort((x, y) => Motor3.forcaItem(cat.item(sl[x]), cat) - Motor3.forcaItem(cat.item(sl[y]), cat)).slice(0, 2);
    for (const s of alvos) {
      const tr = Motor3.simularTroca(estado.sim, cat, baseAtual(), s, it.id); if (!tr.ok) continue;
      dif += `<div class="tcmp"><h5>${t("tip.seTrocar", { nome:esc(cat.item(sl[s]).nome), slot:esc(NOME_SLOT[s]) })}</h5>${difTip(tr.r)}</div>`;
      trocas += `<button class="cap sm" data-eq="${esc(it.id)}" data-slot="${s}">${t("comum.equiparEm", { slot:esc(NOME_SLOT[s]) })}</button>`;
    }
  }
  // Cartão igual ao do jogo (só leitura) + comparação e botões da calculadora fora do cartão.
  return `${cartaoItem(it, { slotEq:eq ? eq[0] : null, fechar:"tipx" })}${dif}
    <div class="tb">${slot && !(eq && eq[0] === slot) ? `<button class="cap sm" data-eq="${esc(it.id)}" data-slot="${slot}">${eq ? t("comum.equiparEm", { slot:esc(NOME_SLOT[slot]) }) : t("comum.equipar")}</button>` : ""}${trocas || (cheio ? `<p class="tno">${t("tip.slotsCheios", { tipo:esc(it.tipo) })}</p>` : "")}${eq ? `<button class="cap ghost sm" data-tirar="${eq[0]}">${t("comum.desequipar")}</button>` : ""}${it._pacote === "custom" ? `<button class="cap ghost sm" data-edit="${esc(it.id)}">${t("comum.editar")}</button>` : ""}</div>`;
}
function tipOrn(o) {
  const ps = pecasOrn(); const peca = ps.includes(ornPeca) ? ornPeca : ps[0];
  const cabe = peca && cat.ornamentosPara(peca).some(x => x.id === o.id);
  let dif = "";
  if (cabe) { const b = clone(estado.sim); b.orn ||= {}; b.orn[peca] = [...(b.orn[peca] || [])]; b.orn[peca][ornFuro ?? 0] = o.id; dif = `<h5>${t("tip.noFuro", { n:(ornFuro ?? 0) + 1, slot:esc(NOME_SLOT[peca]) })}</h5>${difTip(Motor3.calcular(b, cat, baseAtual()).r)}`; }
  return `<div class="th">${o.thumb ? `<span class="ic tic img"><img src="${esc(o.thumb)}" alt=""></span>` : `<span class="ic tic" style="--c:#5ce1e6">${esc(SIGLA(o))}</span>`}<div><b class="tn">${esc(o.nome)}</b><small>${t("tip.ornamento")} · ${ALVO_ORN[o.alvo] || o.alvo}</small></div><button class="x sm tx" data-act="tipx" aria-label="${t("comum.fechar")}">×</button></div>
    ${o.alvo !== "roupa" ? `<h5>${t("tip.naArma")}</h5><ul class="tef">${efLista(o.ef_arma)}</ul>` : ""}${o.alvo !== "arma" ? `<h5>${t("tip.naRoupa")}</h5><ul class="tef">${efLista(o.ef_roupa)}</ul>` : ""}
    ${dif}<div class="tb">${cabe ? `<button class="cap sm" data-aplorn="${esc(o.id)}">${t("tip.aplicarFuro", { n:(ornFuro ?? 0) + 1 })}</button>` : peca ? `<p class="tno">${t("tip.naoServe", { slot:esc(NOME_SLOT[peca]) })}</p>` : `<p class="tno">${t("tip.equipePeca")}</p>`}${o._pacote === "custom" ? `<button class="cap ghost sm" data-editorn="${esc(o.id)}">${t("comum.editar")}</button>` : ""}</div>`;
}
function mostrarTip(chave, fixo, ancora) {
  const tip = $("#tip"); const orn = String(chave).startsWith("o:");
  const obj = orn ? cat.ornamento(chave.slice(2)) : cat.item(chave);
  if (!obj) { esconderTip(true); return; }
  tip.innerHTML = orn ? tipOrn(obj) : tipItem(obj); tip.hidden = false; tip.classList.toggle("fixo", !!fixo);
  const el = ancora || $(orn ? `[data-ornq="${CSS.escape(chave.slice(2))}"]` : `[data-sq="${CSS.escape(chave)}"]`);
  if (matchMedia("(max-width:760px)").matches || !el) { tip.classList.add("sheet"); tip.style.left = tip.style.top = ""; return; }
  tip.classList.remove("sheet");
  const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight;
  let x = r.left - w - 10; if (x < 8) x = r.right + 10; if (x + w > innerWidth - 8) x = Math.max(8, innerWidth - w - 8);
  let y = Math.min(Math.max(8, r.top - 10), innerHeight - h - 8);
  tip.style.left = x + "px"; tip.style.top = Math.max(8, y) + "px";
}
function esconderTip(forca) { if (pin && !forca) return; const tip = $("#tip"); if (tip) tip.hidden = true; if (forca && pin) { pin = null; document.querySelectorAll(".sq.pin[data-sq],.sq.pin[data-ornq]").forEach(e => e.classList.remove("pin")); } }
// Depois de equipar: em Belonging/Relic/Bag o "escolhendo para o slot" passa ao próximo vazio (R1, R2, R3…);
// sem vazio fica sem alvo (o próximo duplo clique avisa em vez de sobrescrever). Slot único: fica nele, como antes.
function proxAlvo(slot) { const def = Catalogo.SLOT[slot]; if (!def || def.secundaria) return slot;
  const multi = Catalogo.SLOTS.filter(s => !s.secundaria && s.tipo === def.tipo && (s.par || "") === (def.par || "")).length > 1;
  return multi ? Motor3.proximoVazio(estado.sim, slot) : slot; }
function equiparItem(id, slot) {
  const r = Motor3.equipar(estado.sim, cat, slot, id); if (!r.ok) { const it = cat.item(id); return toast(it ? t("tip.naoCabeX", { nome:it.nome, slot:NOME_SLOT[slot] || slot }) : t("tip.naoCabe")); }
  estado.sim = r.build; sel = proxAlvo(slot); salvar(); render(); toast(t("tip.equipado", { slot:NOME_SLOT[slot] }));
}
function aplicarOrn(oid) {
  const ps = pecasOrn(); const peca = ps.includes(ornPeca) ? ornPeca : ps[0]; if (!peca) return toast(t("tip.equipePeca"));
  const n = Catalogo.SLOT[peca].orn; estado.sim.orn ||= {}; estado.sim.orn[peca] = [...(estado.sim.orn[peca] || [])];
  estado.sim.orn[peca][ornFuro ?? 0] = oid; const lst = estado.sim.orn[peca];
  const prox = Array.from({ length:n }, (_, i) => i).find(i => !lst[i]); ornFuro = prox ?? Math.min((ornFuro ?? 0) + 1, n - 1);
  salvar(); render(); toast(t("tip.ornEm", { orn:cat.ornamento(oid)?.nome, slot:NOME_SLOT[peca] }));
}

