// ---------- PWA: aviso de sem internet, dados novos / versão nova ("recarregar") e instalar o app ----------
// Um único aviso fixo (#avisoApp) embaixo; no celular fica acima da barra de navegação. Não cobre modais (z-index abaixo do véu).
const PWA = { aviso:null, instalar:globalThis.__calc9dInstalar || null, swEspera:null, dadosNovos:null };
function pwaAviso(tipo, html, botoes = []) {
  let el = $("#avisoApp");
  if (!el) { el = document.createElement("div"); el.id = "avisoApp"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  PWA.aviso = tipo; el.dataset.tipo = tipo; el.hidden = false;
  el.innerHTML = `<span class="avtx">${html}</span>${botoes.map(([id, txt, cls]) => `<button class="cap ${cls || ""}" data-pwa="${id}">${esc(txt)}</button>`).join("")}<button class="x sm" data-pwa="fechar" aria-label="${esc(t("pwa.dispensar"))}">×</button>`;
}
function pwaEsconder(tipo) { const el = $("#avisoApp"); if (el && (!tipo || PWA.aviso === tipo)) { el.hidden = true; PWA.aviso = null; } }
function pwaDadosTxt() { const d = globalThis.CALC9D_DADOS || {}; return t("pwa.offline", { data:d.data ? ctData(d.data, false) : "—", v:d.versao || "?" }); }
function pwaEstadoRede() {
  if (!navigator.onLine) pwaAviso("offline", esc(pwaDadosTxt()));
  else if (PWA.aviso === "offline") { pwaEsconder("offline"); toast(t("pwa.online")); pwaChecarDados(); }
}
// Dados novos: compara o manifest publicado com o que esta aba carregou (versão dos dados e de cada pacote).
function pwaChecarDados() { return pwaChecarDados_(); }   // (função comum: visível aos roteiros de QA)
async function pwaChecarDados_() {
  const D = globalThis.CALC9D_DADOS; if (!D || !navigator.onLine || location.protocol === "file:") return;
  try {
    const raiz = ((globalThis.CALC9D_CONFIG || {}).dados || "data/").replace(/\/?$/, "/");
    const r = await fetch(raiz + "manifest.json", { cache:"no-cache" }); if (!r.ok) return; const man = await r.json();
    const agora = (man.pacotes || []).map(e => e.id + ":" + (e.hash || "")).sort().join(",") + "|" + man.versao_dados;
    const antes = (D.hashes || []).slice().sort().join(",") + "|" + D.versao;
    if (agora !== antes) { PWA.dadosNovos = man.versao_dados; if (PWA.aviso !== "versao") pwaAviso("dados", esc(t("pwa.novosDados", { v:man.versao_dados })), [["recarregar", t("pwa.recarregar")]]); }
  } catch { /* sem rede: tenta depois */ }
}
function pwaInstalar() {
  const p = PWA.instalar; if (!p) return;
  PWA.instalar = null; globalThis.__calc9dInstalar = null;
  try { p.prompt(); p.userChoice?.finally?.(() => {}); } catch { /* navegador recusou */ }
}
document.addEventListener("click", e => {
  const b = e.target.closest?.("#avisoApp [data-pwa]"); if (!b) return;
  const a = b.dataset.pwa;
  if (a === "fechar") return pwaEsconder();
  if (a === "recarregar") { if (PWA.swEspera) { PWA.swEspera.postMessage({ tipo:"pular" }); return; } location.reload(); }
});
addEventListener("online", pwaEstadoRede); addEventListener("offline", pwaEstadoRede);
addEventListener("beforeinstallprompt", e => { e.preventDefault(); PWA.instalar = e; });
addEventListener("appinstalled", () => { PWA.instalar = null; globalThis.__calc9dInstalar = null; });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pwaChecarDados(); });
setInterval(pwaChecarDados, 30 * 60 * 1000);
// Versão nova do site (service worker novo esperando): pergunta antes de trocar; ao trocar, recarrega.
if ("serviceWorker" in navigator && location.protocol === "https:") {
  const vigiar = reg => {
    const avisar = w => { PWA.swEspera = w; pwaAviso("versao", esc(t("pwa.novaVersao")), [["recarregar", t("pwa.recarregar")]]); };
    if (reg.waiting && navigator.serviceWorker.controller) avisar(reg.waiting);
    reg.addEventListener("updatefound", () => { const w = reg.installing; w?.addEventListener("statechange", () => { if (w.state === "installed" && navigator.serviceWorker.controller) avisar(w); }); });
  };
  navigator.serviceWorker.ready.then(vigiar).catch(() => {});
  let recarregou = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => { if (PWA.swEspera && !recarregou) { recarregou = true; location.reload(); } });
}
// Carregou do retrato embutido (sem rede) ou está offline agora: avisa que está usando os últimos dados.
if (!navigator.onLine || (globalThis.CALC9D_DADOS?.origem === "retrato" && location.protocol !== "file:")) pwaAviso("offline", esc(pwaDadosTxt()));
