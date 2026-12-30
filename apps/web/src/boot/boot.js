// Carga dos dados em tempo de execução: data/manifest.json → pacotes (packs/<id>/*.json) → globais PACOTE_* → interface.
// Sem rede (file://, offline sem cache, erro no servidor): usa o retrato embutido data/snapshot.js (mesmos dados do build).
import { montarPacote, mapearThumbs } from "../../../../packages/data/lib/assemble.js";

const CFG = globalThis.CALC9D_CONFIG || {};
// O convite de instalação (PWA) pode chegar antes da interface: guarda para o botão "Instalar app" do menu.
addEventListener("beforeinstallprompt", e => { e.preventDefault(); globalThis.__calc9dInstalar = e; });
const DADOS = (CFG.dados || "data/").replace(/\/?$/, "/");   // relativo ao index.html (miniaturas viram "data/thumbs/…")
const BUILD = CFG.build || "";

function script(src) {
  return new Promise((ok, falha) => { const s = document.createElement("script"); s.src = src; s.async = false;
    s.onload = ok; s.onerror = () => falha(new Error("falhou: " + src)); document.body.appendChild(s); });
}
async function json(url, op) {
  const r = await fetch(url, op); if (!r.ok) throw new Error(r.status + " " + url); return r.json();
}
async function daRede() {
  const man = await json(DADOS + "manifest.json", { cache: "no-cache" });
  // Um arquivo só com todos os pacotes (sem campos que a tela não usa): uma ida à rede em vez de ~45.
  if (man.bundle) { const b = await json(DADOS + man.bundle); return { manifesto: man, pacotes: b.pacotes, origem: "rede" }; }
  const pacotes = await Promise.all(man.pacotes.map(async e => {
    const dir = DADOS + e.meta.replace(/[^/]+$/, ""), v = e.hash ? "?v=" + e.hash : "";
    const meta = await json(DADOS + e.meta + v);
    return { id: e.id, global: e.global, pacote: await montarPacote(meta, rel => json(dir + rel + v)) };
  }));
  return { manifesto: man, pacotes, origem: "rede" };
}
async function doRetrato() {
  if (!globalThis.__CALC9D_SNAPSHOT) await script(DADOS + "snapshot.js" + (BUILD ? "?v=" + BUILD : ""));
  const s = globalThis.__CALC9D_SNAPSHOT; delete globalThis.__CALC9D_SNAPSHOT;
  return { manifesto: s.manifesto, pacotes: s.pacotes, origem: "retrato" };
}
function publicar(d) {
  for (const x of d.pacotes) { mapearThumbs(x.pacote, t => /^data:/.test(t) ? t : DADOS + t); globalThis[x.global] = x.pacote; }
  // Pacotes além do base, na ordem do manifest: a interface carrega todos (inclusive os novos que o pipeline publicar).
  globalThis.CALC9D_PACOTES = d.pacotes.filter(x => x.id !== "base").map(x => x.pacote);
  globalThis.CALC9D_DADOS = { versao: d.manifesto.versao_dados, data: d.manifesto.data, origem: d.origem, pacotes: d.pacotes.map(x => x.id + "@" + x.pacote.versao),
    hashes: (d.manifesto.pacotes || []).map(e => e.id + ":" + (e.hash || "")) };
}
(async () => {
  let d;
  try { if (location.protocol === "file:") throw new Error("file://"); d = await daRede(); }
  catch (e) { console.info("[calc9d] dados do retrato embutido:", e.message); d = await doRetrato(); }
  publicar(d);
  await script(CFG.app || "assets/app.js" + (BUILD ? "?v=" + BUILD : ""));
  if ("serviceWorker" in navigator && location.protocol === "https:" && CFG.pwa !== false) navigator.serviceWorker.register("sw.js").catch(() => {});
})().catch(e => { console.error("[calc9d]", e); const el = document.getElementById("estado"); if (el) el.textContent = "⚠ " + e.message; });
