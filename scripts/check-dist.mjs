// Confere o build (dist/): o núcleo minificado (assets/core.js) e os dados publicados (data/ e snapshot.js)
// dão o mesmo catálogo e o mesmo cálculo que os módulos-fonte. Uso: node scripts/check-dist.mjs (depois do build)
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm";
import Catalogo from "../packages/engine/src/catalog.js"; import Motor3 from "../packages/engine/src/engine.js";
import { carregarPacotes } from "../packages/data/lib/load-node.mjs";
import { montarPacote } from "../packages/data/lib/assemble.js";
const DIST = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../dist");
let falhas = 0; const ok = (c, m) => { console.log((c ? "  ✔ " : "  ✖ ") + m); if (!c) falhas++; };
const ctx = { console, window: {} }; ctx.globalThis = ctx; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(DIST, "assets/core.js"), "utf8"), ctx);
vm.runInContext(fs.readFileSync(path.join(DIST, "data/snapshot.js"), "utf8"), ctx);
const C = ctx.Catalogo, M = ctx.Motor3, snap = ctx.window.__CALC9D_SNAPSHOT;
ok(!!C && !!M && !!ctx.I18n && !!ctx.Calc9dContrib, "core.js expõe Catalogo, Motor3, I18n e Calc9dContrib");
const fonte = (await carregarPacotes()).map(x => x.pacote);
const man = JSON.parse(fs.readFileSync(path.join(DIST, "data/manifest.json"), "utf8"));
const rede = [];
for (const e of man.pacotes) { const dir = path.join(DIST, "data", path.dirname(e.meta));
  rede.push(await montarPacote(JSON.parse(fs.readFileSync(path.join(DIST, "data", e.meta), "utf8")), r => JSON.parse(fs.readFileSync(path.join(dir, r), "utf8")))); }
const J = o => JSON.stringify(o);
ok(J(rede) === J(fonte), `data/packs (${rede.length} pacotes, minificados) = packages/data`);
const FORA = new Set(["nota", "fonte", "icone_url", "tooltip_url"]);
const enxuto = o => Array.isArray(o) ? o.map(enxuto) : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).filter(([k]) => !FORA.has(k)).map(([k, v]) => [k, enxuto(v)])) : o;
ok(J(snap.pacotes.map(x => x.pacote)) === J(fonte.map(enxuto)), "snapshot.js = packages/data (sem nota/fonte/links)");
const bun = JSON.parse(fs.readFileSync(path.join(DIST, "data/bundle.json"), "utf8"));
ok(!!man.bundle && J(bun.pacotes.map(x => x.pacote)) === J(fonte.map(enxuto)), "data/bundle.json = packages/data (sem nota/fonte/links)");
{ const cB = C.criarCatalogo(JSON.parse(J(bun.pacotes.map(x => x.pacote))), { efeitos: M.EFEITOS }), cE = Catalogo.criarCatalogo(fonte.map(enxuto), { efeitos: Motor3.EFEITOS });
  ok(cB.erros.length === 0 && cB.itens.length === cE.itens.length, `catálogo do bundle carrega sem erros (${cB.itens.length} itens)`); }
const thumbs = fonte.flatMap(p => ["itens", "ornamentos", "epithets", "pets"].flatMap(k => (p[k] || []).map(x => x.thumb).filter(Boolean)));
ok(thumbs.every(t => fs.existsSync(path.join(DIST, "data", t))), `todas as ${thumbs.length} miniaturas existem em dist/data`);
const S = c => J({ i: c.itens, s: c.sets, o: c.ornamentos, e: c.epithets, p: c.pets, b: c.band, r: c.refino, er: c.erros });
const cF = Catalogo.criarCatalogo(fonte, { efeitos: Motor3.EFEITOS }), cD = C.criarCatalogo(JSON.parse(J(rede)), { efeitos: M.EFEITOS });
ok(S(cF) === S(cD) && cD.erros.length === 0, `catálogo do build = fonte (${cD.itens.length} itens, 0 erros)`);
let b = M.sanearBuild(C.migrarBuild({ v: 3, nome: "x", nivel: 200, chi: { Str: 50, Ess: 50, Wis: 50, Con: 50, Dex: 50 }, slots: {}, orn: {}, epithet: "", elixir: {}, band: {}, guardian: { pet: "none", skills: [] }, comrade: { Res: [0, 0, 0, 0] }, refino: {}, scroll: {} })).build;
for (const s of C.SLOTS) { if (s.secundaria) continue; const it = cD.itens.find(i => cD.slotAceita(s.id, i) && M.equipar(b, cD, s.id, i.id).ok); if (it) b = M.equipar(b, cD, s.id, it.id).build; }
const base = { attr: { Str: 0, Ess: 0, Wis: 0, Con: 0, Dex: 0 }, Life: 0, Vital: -12 };
ok(J(M.calcular(JSON.parse(J(b)), cD, base)) === J(Motor3.calcular(JSON.parse(J(b)), cF, base)), "Motor3.calcular do build minificado = fonte");
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nBUILD CONFERIDO"); process.exit(falhas ? 1 : 0);
