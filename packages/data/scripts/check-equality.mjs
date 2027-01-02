// Prova de equivalência: o catálogo montado de packages/data é IGUAL ao dos pacotes JS da v4.
//  1) cada pacote (com miniaturas voltando a data URL) é idêntico byte a byte ao legado (JSON.stringify, mesma ordem de chaves);
//  2) Catalogo.criarCatalogo dá o mesmo catálogo mesclado (itens, sets, ornamentos, epithets, pets, band, refino, erros e avisos);
//  3) com as miniaturas por caminho (como no site) o catálogo valida sem erros e só difere no campo thumb;
//  4) uma build com todos os slots preenchidos dá o mesmo resultado no Motor3.calcular nos dois catálogos.
// Uso: node packages/data/scripts/check-equality.mjs [/caminho/src/v3]   (sai com código 1 se algo diferir)
import fs from "node:fs"; import { createRequire } from "node:module";
import { lerLegado, ORDEM, LEGADO_PADRAO } from "./legacy.mjs";
import { pacotesPorGlobal } from "../lib/load-node.mjs";
import Catalogo from "../../engine/src/catalog.js";
import Motor3 from "../../engine/src/engine.js";

const SRC = process.argv[2] || LEGADO_PADRAO;
let falhas = 0; const ok = (c, m) => { console.log((c ? "  ✔ " : "  ✖ ") + m); if (!c) falhas++; };
if (!fs.existsSync(SRC)) { console.log(`(legado não encontrado em ${SRC}: conferência pulada)`); process.exit(0); }
const L = lerLegado(SRC);
// O pacote de miniaturas foi renomeado no site (sem dado pessoal no id); o conteúdo segue idêntico ao legado.
if (L.PACOTE_MINIATURAS?.id === "miniaturas-roninn") L.PACOTE_MINIATURAS.id = "miniaturas-jogo";
const N = await pacotesPorGlobal({ thumbs: "dataurl" });
const NP = await pacotesPorGlobal({ thumbs: "caminho" });
const globs = ORDEM.map(o => o[0]);

console.log("[1] Pacotes idênticos ao legado");
for (const g of globs) ok(JSON.stringify(N[g]) === JSON.stringify(L[g]), `${g} (${L[g].id})`);

const S = c => JSON.stringify({ itens: c.itens, sets: c.sets, ornamentos: c.ornamentos, epithets: c.epithets, pets: c.pets, pet_comuns: c.pet_comuns,
  band: c.band, classes: c.classes, refino: c.refino, tipos_arma: c.tipos_arma, erros: c.erros, avisos: c.avisos, pacotes: c.pacotes?.map(p => p.id ?? p) });
const opc = { efeitos: Motor3.EFEITOS };
const catL = Catalogo.criarCatalogo(globs.map(g => L[g]), opc), catN = Catalogo.criarCatalogo(globs.map(g => N[g]), opc), catP = Catalogo.criarCatalogo(globs.map(g => NP[g]), opc);
console.log("\n[2] Catálogo mesclado");
ok(S(catL) === S(catN), `mesmo catálogo: ${catL.itens.length} itens, ${Object.keys(catL.sets).length} sets, ${catL.ornamentos.length} ornamentos, ${catL.epithets.length} epithets, ${catL.pets.length} pets`);
ok(catL.erros.length === catN.erros.length && catL.avisos.length === catN.avisos.length, `mesmos erros/avisos (${catL.erros.length}/${catL.avisos.length})`);

console.log("\n[3] Miniaturas por caminho (site)");
ok(catP.erros.length === catL.erros.length, `valida igual com thumbs/<hash>.<ext> (${catP.erros.length} erros)`);
const semThumb = c => JSON.parse(S(c), (k, v) => k === "thumb" ? undefined : v);
ok(JSON.stringify(semThumb(catP)) === JSON.stringify(semThumb(catL)), "fora o campo thumb, catálogo idêntico");
const nT = c => ["itens", "ornamentos", "epithets", "pets"].reduce((a, k) => a + c[k].filter(x => x.thumb).length, 0);
ok(nT(catP) === nT(catL), `mesmo nº de registros com miniatura (${nT(catL)})`);

console.log("\n[4] Mesmo cálculo");
function buildCheia(cat) {
  let b = Motor3.sanearBuild(Catalogo.migrarBuild({ v: 3, nome: "eq", nivel: 252, chi: { Str: 100, Ess: 60, Wis: 295, Con: 345, Dex: 390 }, slots: {}, orn: {}, epithet: cat.epithets[0]?.id || "", elixir: {}, band: {}, guardian: { pet: "none", skills: [] }, comrade: { Res: [0, 0, 0, 0] }, refino: {}, scroll: {} })).build;
  for (const s of Catalogo.SLOTS) { if (s.secundaria) continue;
    for (const it of cat.itens.filter(i => cat.slotAceita(s.id, i))) { const r = Motor3.equipar(b, cat, s.id, it.id); if (r.ok) { b = r.build; break; } } }
  for (const s of Object.keys(b.slots)) { const os = cat.ornamentosPara(s); if (os.length) b.orn[s] = [0, 1, 2, 3].map(i => os[i % os.length].id); }
  return b;
}
const bL = buildCheia(catL), bN = buildCheia(catN);
ok(JSON.stringify(bL) === JSON.stringify(bN), `mesma build (${Object.keys(bL.slots).length} slots equipados)`);
const base = { attr: { Str: 0, Ess: 0, Wis: 0, Con: 0, Dex: 0 }, Life: 0, Vital: -12 };
const rL = Motor3.calcular(bL, catL, base), rN = Motor3.calcular(bN, catN, base), rP = Motor3.calcular(bL, catP, base);
ok(JSON.stringify(rL) === JSON.stringify(rN) && JSON.stringify(rL) === JSON.stringify(rP), "Motor3.calcular idêntico (data URL, caminho e legado)");
console.log("\n[5] Motor portado (ES module) × motor original da v4 (src/v3/catalog.js + engine3.js)");
{ const req = createRequire(SRC + "/x.js"); const CatO = req("./catalog.js"), MotO = req("./engine3.js");
  const catO = CatO.criarCatalogo(globs.map(g => L[g]), { efeitos: MotO.EFEITOS });
  ok(S(catO) === S(catN), "criarCatalogo original = portado");
  const bO = (() => { let b = MotO.sanearBuild(CatO.migrarBuild(JSON.parse(JSON.stringify(bL)))).build; return b; })();
  // [High End], runas e [Addition] (26/12/2026) só existem no site: compara sem a linha [High End] dos itens.
  const semHE = g => { const p = JSON.parse(JSON.stringify(N[g])); (p.itens || []).forEach(i => delete i.high_end); return p; };
  const catSemHE = Catalogo.criarCatalogo(globs.map(semHE), opc);
  const semNovos = x => { const c = JSON.parse(JSON.stringify(x)); delete c.r.PvpDefC; delete c.r.Excesso; return c; };   // PVP Def (C) e Excesso (teto) só existem no site
  ok(JSON.stringify(MotO.calcular(bO, catO, base)) === JSON.stringify(semNovos(Motor3.calcular(bN, catSemHE, base))), "Motor3.calcular original = portado (fora [High End], runas e [Addition], que o legado não tem)");
  // O site pode ganhar funções novas (ex.: limparBuild); nada da API da v4 pode sumir.
  const NOVAS_SITE = ["limparBuild", "temParaLimpar", "LIMPAR_SLOTS", "LIMPAR_GRUPOS", "forcaItem", "FORCA_TOPO",
    "sanearLinhas", "efLinhas", "OPCOES", "OPCOES_LISTA", "RUNA_MAX", "ADICAO_MAX", "RUNA_CONHECIDO", "RUNA_OPCOES", "RUNA_NIVEL_MAX", "ADICAO_VISTO", "ADICAO_OPCOES", "temRunas", "temAdicao", "aceitaScroll"];
  const mot = Object.keys(Motor3).filter(k => !NOVAS_SITE.includes(k)).sort();
  ok(JSON.stringify(Object.keys(MotO).sort()) === JSON.stringify(mot) && JSON.stringify(Object.keys(CatO).sort()) === JSON.stringify(Object.keys(Catalogo).sort()), "mesma API pública da v4 (Motor3 e Catalogo; o site só acrescenta)");
}
console.log(falhas ? `\n${falhas} DIFERENÇA(S)` : "\nCATÁLOGO IDÊNTICO AO DA v4");
process.exit(falhas ? 1 : 0);
