// ---------- Vassourinha: limpar a build inteira ou uma parte ----------
// Botão no cabeçalho (menu com todas as partes) + vassourinhas nos cabeçalhos dos painéis, do baú e das Relics.
// A limpeza age na simulação e pode ser desfeita pelo aviso ("Desfazer" volta exatamente ao que era antes).
const VASS_SVG = `<svg class="vsvg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 3.5l-7.2 7.2"/><path d="M11.6 9.6l2.8 2.8-1 1c-.5 2.9-2.6 5.6-6 6.9L3 16c1.3-3.4 4-5.5 6.9-6z"/><path d="M6.3 14.6l2.6 2.6M4.9 17.4l1.7 1.7"/></svg>`;
const LP_SECOES = [["lp.secItens", ["itens", "armas", "roupas", "deco", "belongings", "bags", "relics"]], ["lp.secOutros", ["epithet", "orn", "ref", "chi", "elixir", "yysb", "pet", "band"]]];
// Vassourinha de cada painel e de cada aba do baú.
const LP_PAINEL = { ref:"ref", orn:"orn", elx:"chi,elixir", yy:"yysb" };
const LP_ABA = { arma:"armas", roupa:"roupas", deco:"deco", belonging:"belongings", relic:"relics", bag12:"bags", bag34:"bags", orn:"orn" };
const lpNome = g => t("lp.g." + g);
const lpTem = g => g.split(",").some(x => Motor3.temParaLimpar(estado.sim, x));
const vassBtn = (grupo, cls = "") => `<button class="vass ${cls}" data-limpar="${grupo}" aria-label="${esc(t("lp.limparX", { o:lpNome(grupo) }))}" title="${esc(t("lp.limparX", { o:lpNome(grupo) }))}" ${lpTem(grupo) ? "" : "disabled"}>${VASS_SVG}</button>`;

function menuLimparHTML() {
  const item = g => `<button role="menuitem" data-limpar="${g}" ${lpTem(g) ? "" : "disabled"}>${VASS_SVG}<span><b>${esc(lpNome(g))}</b></span></button>`;
  return `<button role="menuitem" class="tudo" data-limpar="tudo" ${lpTem("tudo") ? "" : "disabled"}>${VASS_SVG}<span><b>${esc(lpNome("tudo"))}</b><small>${esc(t("lp.g.tudoDica"))}</small></span></button>`
    + LP_SECOES.map(([k, gs]) => `<p class="lsec">${esc(t(k))}</p>${gs.map(item).join("")}`).join("");
}
function abrirMenuLimpar() { const m = $("#vassm"); m.innerHTML = menuLimparHTML(); m.hidden = false; $("#vass").setAttribute("aria-expanded", "true"); (m.querySelector("button:not([disabled])") || m.querySelector("button"))?.focus(); }
function fecharMenuLimpar(foco) { const m = $("#vassm"); if (!m || m.hidden) return; m.hidden = true; $("#vass").setAttribute("aria-expanded", "false"); if (foco) $("#vass").focus(); }

function avisoDesfazer(msg, fn) {
  const el = $("#toast"); el.innerHTML = `<span>${esc(msg)}</span><button class="cap sm lpundo" data-lpundo>${esc(t("hdr.undo"))}</button>`;
  el.classList.add("acao"); el.hidden = false; el._fn = fn; clearTimeout(el._t);
  el._t = setTimeout(() => { el.hidden = true; el.classList.remove("acao"); el._fn = null; }, 8000);
}
function limparParte(grupos, botao) {
  const antes = clone(estado.sim);
  let b = estado.sim; for (const g of grupos.split(",")) b = Motor3.limparBuild(b, g);
  if (JSON.stringify(b) === JSON.stringify(Motor3.sanearBuild(antes).build)) { toast(t("lp.nada")); return; }
  const aplicar = () => {
    estado.sim = b; sel = null; if (typeof pop !== "undefined" && pop) fecharPop();
    salvar(); render();
    avisoDesfazer(t("lp.feito", { o:lpNome(grupos) }), () => { estado.sim = antes; salvar(); render(); toast(t("lp.voltou")); });
    anuncia(t("lp.feito", { o:lpNome(grupos) }));
  };
  fecharMenuLimpar();
  // A vassourinha "varre" antes de a tela mudar (sem animação quando o sistema pede menos movimento).
  const ico = botao?.querySelector(".vsvg") || $("#vass .vsvg");
  if (ico && !matchMedia("(prefers-reduced-motion: reduce)").matches) { ico.classList.remove("varre"); void ico.getBoundingClientRect(); ico.classList.add("varre"); setTimeout(aplicar, 420); }
  else aplicar();
}

document.addEventListener("click", e => {
  const tg = e.target;
  const undo = tg.closest("[data-lpundo]");
  if (undo) { e.stopPropagation(); const el = $("#toast"); const fn = el._fn; el.hidden = true; el.classList.remove("acao"); el._fn = null; if (fn) fn(); return; }
  if (tg.closest("#vass")) { e.stopPropagation(); if ($("#vassm").hidden) abrirMenuLimpar(); else fecharMenuLimpar(); return; }
  const lb = tg.closest("[data-limpar]");
  if (lb) { e.stopPropagation(); e.preventDefault(); if (!lb.disabled) limparParte(lb.dataset.limpar, lb); return; }
  if (!tg.closest("#vassm")) fecharMenuLimpar();
}, true);
document.addEventListener("keydown", e => {
  const m = $("#vassm"); if (!m || m.hidden || !e.target.closest?.("#vassm,#vass")) return;
  if (e.key === "Escape") { e.preventDefault(); fecharMenuLimpar(true); return; }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault(); const bs = [...m.querySelectorAll("button:not([disabled])")]; if (!bs.length) return;
    const i = bs.indexOf(document.activeElement); bs[(i + (e.key === "ArrowDown" ? 1 : -1) + bs.length) % bs.length].focus();
  }
});

// Aviso único depois da limpeza geral de jan/2027: oferece trazer de volta a build que estava no navegador.
function avisoPaginaLimpa() {
  let c; try { if (!localStorage.getItem("calc9d_aviso_limpo")) return; localStorage.removeItem("calc9d_aviso_limpo"); c = JSON.parse(localStorage.getItem("calc9d_copia_2027") || "null"); } catch { return; }
  if (!c) return;
  const el = $("#toast"); el.innerHTML = `<span>${esc(t("lp.limpo"))}</span><button class="cap sm lpundo" data-lpundo>${esc(t("lp.recuperar"))}</button>`;
  el.classList.add("acao"); el.hidden = false; clearTimeout(el._t);
  el._fn = () => { try {
    for (const k of ["atual", "sim", "telac"]) if (c[k]) localStorage.setItem("calc9d_" + k, c[k]);
    localStorage.removeItem("calc9d_copia_2027");
  } catch {} location.reload(); };
  el._t = setTimeout(() => { el.hidden = true; el.classList.remove("acao"); el._fn = null; }, 15000);
}
