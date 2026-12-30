// Service worker (só em https). Estratégia:
//  - casca (index, assets com ?v=)  : stale-while-revalidate, cache versionado pelo build ("calc9d-casca-<build>")
//  - navegação sem rede             : devolve o index.html da casca (o app abre offline com os últimos dados)
//  - data/manifest.json             : network-first (cai no cache offline) — é por ele que chegam dados novos
//  - data/bundle.json e packs (?v=hash): cache-first (o hash muda quando o conteúdo muda); o snapshot.js não é pré-cacheado
//  - data/thumbs/<sha>.webp         : cache-first (nome = hash do conteúdo, imutável)
// Atualização: o SW novo instala e ESPERA; a página mostra "Nova versão — Recarregar" e manda {tipo:"pular"}.
const VERSAO = "__BUILD__", CASCA = "calc9d-casca-" + VERSAO, DADOS = "calc9d-dados-v2";
const PRE = ["./", "index.html", "config.js?v=" + VERSAO, "manifest.webmanifest", "assets/app.css?v=" + VERSAO, "assets/core.js?v=" + VERSAO, "assets/boot.js?v=" + VERSAO,
  "assets/app.js?v=" + VERSAO, "assets/logo.webp", "assets/icon-192.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CASCA).then(c => c.addAll(PRE))); });
self.addEventListener("message", e => { if (e.data?.tipo === "pular") self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.startsWith("calc9d-casca-") && k !== CASCA) || (k.startsWith("calc9d-dados") && k !== DADOS)).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
const guardar = (nome, req, r) => { if (r.ok && r.type !== "opaque") caches.open(nome).then(c => c.put(req, r.clone())); return r; };
const cacheFirst = async (req, nome) => (await caches.match(req)) || fetch(req).then(r => guardar(nome, req, r));
const networkFirst = async (req, nome) => { try { return guardar(nome, req, await fetch(req)); } catch { return (await caches.match(req)) || Response.error(); } };
const swr = async (req, nome) => { const c = await caches.match(req); const f = fetch(req).then(r => guardar(nome, req, r)).catch(() => c); return c || f; };
const navegar = async req => { try { return guardar(CASCA, req, await fetch(req)); }
  catch { return (await caches.match(req, { ignoreSearch: true })) || (await caches.match("index.html", { ignoreSearch: true })) || (await caches.match("./")) || Response.error(); } };
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url); if (e.request.method !== "GET" || u.origin !== location.origin) return;
  if (e.request.mode === "navigate") return e.respondWith(navegar(e.request));
  if (u.pathname.endsWith("/data/manifest.json")) return e.respondWith(networkFirst(e.request, DADOS));
  if (u.pathname.endsWith("/data/bundle.json") || u.pathname.includes("/data/packs/") || u.pathname.includes("/data/thumbs/")) return e.respondWith(cacheFirst(e.request, DADOS));
  e.respondWith(swr(e.request, CASCA));
});
