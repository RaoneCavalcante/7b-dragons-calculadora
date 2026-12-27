// Portado de src/v3/test3.js (v4) por tools/legacy/port-tests.mjs — corpo original; require resolvido por ./shim.mjs.
import { criarRequire, DIR_API } from "./shim.mjs";
const require = criarRequire(); const __dirname = DIR_API;
// Testes v3: os 15 prints do jogo + equivalência com o motor v2 + catálogo, refino e migração.
// Uso: node src/v3/test3.js
const Catalogo = require("./catalog.js"), M = require("./engine3.js"), BASEPKG = require("./data3.js");
const D = require("../data.js"), E2 = require("../engine.js");
const clone = o => JSON.parse(JSON.stringify(o));
let falhas = 0; const ok = (c, msg) => { if (!c) { falhas++; console.log("  ✖", msg); } else console.log("  ✔", msg); };

const cat = Catalogo.criarCatalogo([BASEPKG]);
ok(cat.erros.length === 0, `pacote base válido (${cat.erros.length} erros, ${cat.avisos.length} avisos)`);
cat.avisos.forEach(a => console.log("    ⚠", a.caminho, a.msg));
const base = M.calibrarCatalogo(cat);
const REF = cat.calibracao.build;

// ---- 1) 15 testes contra prints ----
console.log("\n[1] Prints do jogo");
function only(keys) { const b = clone(REF); for (const s in b.slots) if (!keys.includes(s)) delete b.slots[s]; return b; }
const roupas = ["Hat", "Jacket", "Pants", "Boots", "Wristbands"], bags = ["Bag1", "Bag2", "Bag3", "Bag4"];
const R = n => Array.from({ length:n }, (_, i) => "R" + (i + 1));
const T = [
  ["bags+epithet", only(bags), { Life:141590, Vital:119285, CKDmg:85370, Def:24474, CKDef:34817, AR:55899, CKAR:60945, Dodge:36777, CKDodge:48861, Crit:255, CritDmg:720, CritDef:720, WD:400, Yin:32819, Body:32710 }],
  ["+hat", only([...bags, "Hat"]), { Life:167466, CKDmg:119340, Def:24474, CKDef:35042, CKAR:61695, Dodge:36787, Yin:43269 }],
  ["+jacket", only([...bags, "Hat", "Jacket"]), { Life:188466, Vital:156580, CKDmg:135340, AR:61488, CKDef:35792, Crit:435, CritDef:970, Yin:53719 }],
  ["+pants", only([...bags, "Hat", "Jacket", "Pants"]), { Life:197966, Vital:168580, CKDmg:153585, Def:40974, AR:66438, CKDef:39992, Dodge:40387, CKAR:67695, CKDodge:53671, Crit:535, CritDmg:860, Yin:68019 }],
  ["+boots", only([...bags, "Hat", "Jacket", "Pants", "Boots"]), { Life:202966, Vital:175580, CKDmg:171035, Def:42574, AR:69738, Dodge:44987, CKAR:74495, CKDef:42767, CKDodge:58371, CritDef:1145, Yin:76819 }],
  ["+wrist", only([...bags, ...roupas]), { CKDmg:207144, CKAR:81589, CKDef:42977, Crit:550, CritDmg:960, WD:570, Yin:85619 }],
  ["+deco", only([...bags, ...roupas, "Deco"]), { Life:297966, Vital:217580, CKDmg:293844, Def:82174, CKDef:87377, AR:89538, Dodge:59387, CKAR:107989, CKDodge:77571, Crit:850, CritDmg:1760, WD:1770, Yin:145578, Body:145728 }],
  ["+spear", only([...bags, ...roupas, "Deco", "arma", "arma2"]), { Life:312966, Vital:232580, CKDmg:363844, AR:89510, Crit:1000, CritDmg:1970, CritDef:1165, WD:1970 }],
  ["+earrings", only([...bags, ...roupas, "Deco", "arma", "arma2", "Belonging1", "Belonging2"]), { Life:406966, Vital:274580, CKDmg:525544, AR:109310, Def:116774, Dodge:73787, CKAR:134389, CKDef:126777, CKDodge:96771, Crit:1250, CritDmg:2370, CritDef:1665, WD:2190, Yin:172578 }],
  ["+DD", only([...bags, ...roupas, "Deco", "arma", "arma2", "Belonging1", "Belonging2", ...R(2)]), { Life:496966, Vital:309580, CKDmg:647794, AR:125810, Def:124774, Crit:1650, CritDmg:3170, CritDef:2215, WD:2740, Yin:192828 }],
  ["+ice (R4)", only([...bags, ...roupas, "Deco", "arma", "arma2", "Belonging1", "Belonging2", ...R(4)]), { Life:576966, Vital:337580, CKDmg:728594, AR:139010, Def:131174, Dodge:95387, CKAR:173989, CKDef:148377, CKDodge:125571, Crit:1870, Yin:260328 }],
  ["+R8", only([...bags, ...roupas, "Deco", "arma", "arma2", "Belonging1", "Belonging2", ...R(8)]), { Life:721966, Vital:404080, CKDmg:967369, AR:170360, Def:146374, Crit:2570, CritDmg:4090, CritDef:3365, WD:3210, Yin:291378 }],
  ["+R12", only([...bags, ...roupas, "Deco", "arma", "arma2", "Belonging1", "Belonging2", ...R(12)]), { Life:940716, Vital:440830, CKDmg:1172981, AR:187685, Def:154774, Dodge:130787, Crit:3220, CritDmg:5090, CritDef:4265, WD:3760, Yin:325128 }],
  ["+R14", only([...bags, ...roupas, "Deco", "arma", "arma2", "Belonging1", "Belonging2", ...R(14)]), { Life:995716, Vital:475830, CKDmg:1255231, AR:204185, Def:162774, Crit:3520, WD:3910, Yin:378212 }],
  ["completo", clone(REF), cat.calibracao.tela],
];
let pior = 0, n = 0;
for (const [nm, b, exp] of T) {
  const res = M.calcular(b, cat, base), r = res.r, out = [];
  for (const k in exp) { if (r[k] === undefined) continue; const err = exp[k] ? Math.abs(r[k] - exp[k]) / Math.abs(exp[k]) * 100 : 0; pior = Math.max(pior, err); if (err > 0.05) out.push(`${k} ${Math.round(r[k])} vs ${exp[k]} (${err.toFixed(2)}%)`); }
  if (res.avisos.length) out.push("avisos: " + res.avisos.join("; "));
  console.log("  " + nm.padEnd(14), out.length ? out.join(" | ") : "ok"); n++;
}
console.log(`  pior erro: ${pior.toFixed(2)}% em ${n} prints`);
ok(n === 15 && pior <= 1.65, `15 prints com pior erro ≤ 1,65% (v2: 1,64%; v14b: ${pior.toFixed(2)}%)`);
// v14b — Attack Rate % / CK Atk Rate % sobre o AR próprio (base + Dex de todas as origens), sem as linhas fixas de AR.
// Mesma regra com e sem nível: as builds abaixo repetem os 15 prints com nivel:252 (caminho da interface).
for (const comNivel of [false, true]) {
  let pAR = 0;
  for (const [, b0, exp] of T) { const b = comNivel ? { ...clone(b0), nivel:252 } : b0, r = M.calcular(b, cat, base).r;
    for (const k of ["AR", "CKAR"]) if (exp[k]) pAR = Math.max(pAR, Math.abs(r[k] - exp[k]) / exp[k] * 100); }
  ok(pAR <= 0.05, `AR e CK AR nos 15 prints ${comNivel ? "COM nivel:252" : "sem nível"}: pior erro ${pAR.toFixed(3)}% (≤ 0,05%)`);
}
{ const r = M.calcular(only(bags), cat, base).r, rj = M.calcular(only([...bags, "Hat", "Jacket"]), cat, base).r;
  ok(Math.abs((rj.AR - r.AR) - 0.10 * r.AR) < 1, `Jacket 10%: +${Math.round(rj.AR - r.AR)} = 10% do AR próprio com bags (${Math.round(r.AR)}), sem constante de referência`);
  const rb = M.calcular(only([...bags, "Hat", "Jacket", "Pants", "Boots"]), cat, base), rw = M.calcular(only([...bags, ...roupas]), cat, base).r;
  const fixo = rb.S.CKAR || 0;
  ok(Math.abs((rw.CKAR - rb.r.CKAR) - 0.10 * (rb.r.CKAR - fixo)) < 1, `Wristbands 10%: vale sobre CK AR ${Math.round(rb.r.CKAR)} − linhas fixas ${fixo} (Hat 750 + Boots 2.800)`); }
ok(M.CONV.KAR === undefined && M.CONV.KCKAR === undefined, "sem constantes do personagem de referência (KAR/KCKAR removidas)");

// ---- 2) Equivalência exata com o motor v2 ----
console.log("\n[2] Equivalência com v2");
const DB2 = { itens:D.ITENS, sets:D.SETS, ornamentos:D.ORNAMENTOS, epithets:D.EPITHETS, band:D.BAND, guardians:D.GUARDIANS, guardianComuns:D.GUARDIAN_COMUNS };
const base2 = E2.calibrar(D.BUILD_REF, D.TELA_REF, DB2);
let maxDif = 0;
const casos = [...T.map(t => t[1]), (() => { const b = clone(REF); b.guardian = { pet:"redlegend", skills:["propria", "duel"] }; return b; })(), (() => { const b = clone(REF); b.guardian = { pet:"violet", skills:["propria", "velocity"] }; b.epithet = "ep_3"; return b; })()];
for (const b of casos) {
  const r2 = E2.calcular(b, DB2, base2).r, r3 = M.calcular(b, cat, base).r;
  // AR/CK AR mudaram de propósito na v14b (regra do % sobre o AR próprio); o resto continua idêntico à v2.
  for (const k in r2) if (typeof r2[k] === "number" && k !== "AR" && k !== "CKAR") maxDif = Math.max(maxDif, Math.abs(r2[k] - r3[k]));
}
ok(maxDif < 1e-6, `v3 == v2 em ${casos.length} builds, exceto AR/CK AR (maior diferença ${maxDif})`);

// ---- 3) Catálogo ----
console.log("\n[3] Catálogo");
ok(cat.porSubtipo("Spear").map(i => i.id).join() === "spear", "porSubtipo('Spear')");
ok(cat.porGrupo("roupa").map(i => i.tipo).join() === "Hat,Jacket,Pants,Wristbands,Boots", "roupas na ordem Hat, Jacket, Pants, Wristbands, Boots");
ok(cat.relicsBelonging().length === 1 && cat.relicsBelonging()[0].itens.length === 2, "Belonging separado e agrupado (Ho Hyang/Chulmok)");
const rel = cat.relicsDemais();
ok(rel.some(g => g.set && g.set.id === "dark_dragon" && g.itens.length === 2) && rel[rel.length - 1].set === null && rel[rel.length - 1].itens[0].id === "ice_jewel", `relics agrupadas por conjunto (${rel.length} grupos; sem conjunto no fim)`);
ok(cat.itensParaSlot("Bag1").every(i => i.par === "12") && cat.itensParaSlot("Bag3").every(i => i.par === "34"), "Bag 1/2 e Bag 3/4 separados");
ok(!cat.slotAceita("Bag3", "red_bag1") && cat.slotAceita("Bag2", "red_bag1"), "slotAceita respeita o par de bag");
ok(cat.ornamentosPara("arma").every(o => o.alvo !== "roupa") && cat.ornamentosPara("Hat").every(o => o.alvo !== "arma"), "ornamentosPara separa arma/roupa (ambos nos dois)");

// ---- 4) Pacote de evento, validação ----
console.log("\n[4] Pacotes");
const evento = {
  formato:"calc9d-pacote", versao_formato:3, id:"evento-natal-2026", nome:"Natal 2026", versao:"2026.12.24", depende:["base"],
  sets:{ natal_lanca:{ nome:"Lança de Natal", categoria:"arma", ativacao:{ "1":1 }, linhas:[{ Crit:10 }] } },
  itens:[
    { id:"lanca_natal", nome:"Lança de Natal (pura)", tipo:"arma", subtipo:"Spear", classes:["chikung"], set:"natal_lanca", refino_ref:0, scroll_ref:0, ef:{ WD:100, Crit:50 } },
    { id:"xmas_deco", _mesclar:true, nota:"Atualizado pelo evento" },
  ],
  epithets:[{ id:"ep_2", nome:"[2024] Christmas Epithet", ef:{ YYSB:1000 } }],
  remover:{ ornamentos:["xmas_bead"] },
};
const v = Catalogo.validarPacote(evento);
ok(v.ok, "pacote de evento válido " + Catalogo.formatarErros(v));
const cat2 = Catalogo.criarCatalogo([BASEPKG, evento]);
ok(cat2.item("lanca_natal") && cat2.item("lanca_natal")._pacote === "evento-natal-2026", "item novo do evento entra");
ok(cat2.item("xmas_deco").nota === "Atualizado pelo evento" && cat2.item("xmas_deco").ef.Life === 32500, "_mesclar altera só os campos enviados");
ok(cat2.epithet("ep_2").ef.YYSB === 1000, "epithet sobrescrito pelo evento");
ok(!cat2.ornamento("xmas_bead"), "remover tira ornamento");
ok(cat2.pacotes.map(p => p.id).join() === "base,evento-natal-2026", "lista de pacotes carregados");
const ruim = { formato:"calc9d-pacote", id:"x y", itens:[{ id:"a", nome:"A", tipo:"Chapeu", ef:{ Crit:"10" } }, { id:"b", tipo:"Bag", par:"13", ef:{} }, { id:"c", nome:"C", tipo:"Hat", refino_ref:25, ef:{}, thumb:"https://site/img.png" }], sets:{ s:{ nome:"S", ativacao:{ "2":9 }, linhas:[{}] } } };
const vr = Catalogo.validarPacote(ruim);
console.log(Catalogo.formatarErros(vr).split("\n").map(l => "    " + l).join("\n"));
ok(!vr.ok && vr.erros.length >= 7, `pacote ruim rejeitado com ${vr.erros.length} mensagens`);
const lido = Catalogo.lerPacoteTexto('{ "formato": "calc9d-pacote", "id": "a", }');
ok(!lido.ok && /JSON válido/.test(lido.erros[0].msg), "JSON quebrado: " + lido.erros[0].msg);
const catR = Catalogo.criarCatalogo([BASEPKG, ruim]);
ok(catR.item("spear") && !catR.item("c") && catR.erros.length > 0, "pacote inválido é ignorado na mescla sem derrubar a base");

// ---- 5) Refino ----
console.log("\n[5] Refino / scroll");
const rRef = M.calcular(REF, cat, base).r;
const b16 = M.definirRefino(REF, "arma", 16, 0);
const semTab = M.calcular(b16, cat, base);
ok(Math.abs(semTab.r.CKDmg - rRef.CKDmg) < 1e-9 && semTab.avisos.some(a => /sem tabela/.test(a)), "sem tabela: refino diferente não muda nada e avisa");
const tab = { formato:"calc9d-pacote", id:"refino-teste", versao:"t", refino:{
  arma:{ modo:"acumulado", niveis:{ 16:{ WD:150, PCKDmg:80000 }, 18:{ WD:200, PCKDmg:100000 } } },
  roupa:{ modo:"incremental", niveis:Object.fromEntries(Array.from({ length:18 }, (_, i) => [i + 1, { PCKDmg:1000 }])) },
  scroll:{ niveis:{ 2:{ WD:20 } } } } };
const cat3 = Catalogo.criarCatalogo([BASEPKG, tab]);
const r3ref = M.calcular(REF, cat3, base).r;
ok(Math.abs(r3ref.CKDmg - rRef.CKDmg) < 1e-9 && r3ref.WD === rRef.WD, "com tabela, nível de referência = mesmo resultado (calibração intacta)");
const r16 = M.calcular(b16, cat3, base).r;
ok(Math.abs(r16.CKDmg - (rRef.CKDmg - 20000)) < 1e-9 && Math.abs(r16.WD - (rRef.WD - 50 - 20)) < 1e-9, `lança +16 sem scroll: CK Dmg −20.000 e WD −70 (WD ${rRef.WD} → ${r16.WD})`);
// Roupas vão só até +15 no jogo (dez/2026): o teste do incremental desce de +15 para +12.
const bHat = M.definirRefino(REF, "Hat", 12);
const rHat = M.calcular(bHat, cat3, base);
ok(Math.abs(rHat.r.CKDmg - (rRef.CKDmg - 3000)) < 1e-9 && M.definirRefino(REF, "Hat", 18).refino.Hat === 15, "chapéu +15 → +12 (incremental): −3.000; pedir +18 fica +15");
ok(M.contribuicoes(rHat, "PCKDmg").some(c => /Refino Hat/.test(c.origem)), "contribuicoes mostra a linha do refino");
const est = M.estadoRefino(b16, cat3).find(e => e.slot === "arma");
ok(est.ref === 18 && est.nivel === 16 && est.scroll === 0 && est.total === 16, "estadoRefino da arma (+16, scroll 0, total +16)");
ok(M.estadoRefino(REF, cat3).find(e => e.slot === "arma").total === 20, "referência da lança: +18 + scroll 2 = +20");
const pura = M.equipar(REF, cat2, "arma", "lanca_natal").build;
ok(pura.refino.arma === undefined && M.estadoRefino(pura, cat2).find(e => e.slot === "arma").nivel === 0, "trocar de arma volta ao nível de referência do item novo (+0 para arma pura)");
ok(!M.equipar(REF, cat, "Bag3", "red_bag1").ok, "equipar recusa slot incompatível");

// ---- 6) Migração / localStorage ----
console.log("\n[6] Compatibilidade");
const mem = { calc9d_atual:JSON.stringify(D.BUILD_REF), calc9d_custom:JSON.stringify({ itens:[{ id:"c_x", nome:"Minha arma", tipo:"arma2", ef:{ Crit:5 } }, { id:"c_y", nome:"Meu anel", tipo:"Relic", set:"cs_1", ef:{ Life:100 } }], sets:{ cs_1:{ nome:"Meu set", ativacao:{ 2:1 }, linhas:[{ Crit:1 }] } }, ornamentos:[], epithets:[{ id:"abyssal", nome:"Abyssal (editado)", ef:{ Crit:1 } }] }) };
const ls = { get:(k, d) => mem["calc9d_" + k] ? JSON.parse(mem["calc9d_" + k]) : d, set:(k, v) => { mem["calc9d_" + k] = JSON.stringify(v); } };
const est6 = Catalogo.carregarEstado(ls, BASEPKG.calibracao.build);
ok(est6.atual.v === 3 && est6.atual.refino && est6.sim.slots.arma === "spear", "builds antigas convertidas (v:3, refino/scroll vazios)");
ok(Catalogo.validarPacote(est6.pacotes[0]).ok && est6.pacotes[0].itens[0].tipo === "arma", "calc9d_custom vira pacote 'custom' válido (arma2 → arma)");
const cat6 = Catalogo.criarCatalogo([BASEPKG, ...est6.pacotes]);
const r6a = M.calcular(est6.atual, cat6, base).r;
ok(cat6.epithet("abyssal").nome === "Abyssal (editado)" && Math.abs(r6a.Crit - (rRef.Crit - 199)) < 1e-9, "edições antigas do usuário continuam valendo (epithet editado)");
ok(Math.abs(M.calcular({ ...est6.atual, chi:BASEPKG.calibracao.build.chi, runas:BASEPKG.calibracao.build.runas, adicao:BASEPKG.calibracao.build.adicao }, cat, base).r.CKDmg - rRef.CKDmg) < 1e-9, "build antiga sem campo refino = nível de referência (Chi, runas e [Addition] ausentes, então informados aqui)");
Catalogo.definirThumb(est6.pacotes[0], "spear", "data:image/png;base64,iVBORw0KGgo=");
ok(Catalogo.criarCatalogo([BASEPKG, ...est6.pacotes]).item("spear").thumb.startsWith("data:image/png"), "definirThumb grava miniatura no pacote do usuário");
ok(!Catalogo.definirThumb(est6.pacotes[0], "spear", "https://x/y.png").ok, "miniatura externa recusada");
Catalogo.salvarEstado(ls, est6);
ok(JSON.parse(mem.calc9d_custom).itens.length === 2 && Array.isArray(JSON.parse(mem.calc9d_pacotes)), "salvarEstado grava calc9d_pacotes e não mexe em calc9d_custom");
const imp2 = Catalogo.importarTexto(JSON.stringify({ versao:2, atual:D.BUILD_REF, sim:D.BUILD_REF, custom:JSON.parse(mem.calc9d_custom) }));
ok(imp2.ok && imp2.tipo === "estado" && imp2.estado.pacotes[0].id === "custom", "importarTexto aceita exportação da v2");
const imp3 = Catalogo.importarTexto(Catalogo.exportarEstado(est6));
ok(imp3.ok && imp3.estado.atual.v === 3, "exportarEstado/importarTexto ida e volta");
ok(Catalogo.importarTexto(JSON.stringify(evento)).tipo === "pacote", "importarTexto reconhece pacote de evento");
const fs = require("fs"), path = require("path");
const ex = JSON.parse(fs.readFileSync(path.join(__dirname, "API.md"), "utf8").split("```json")[1].split("```")[0]);
ok(Catalogo.validarPacote(ex).ok && Catalogo.criarCatalogo([BASEPKG, ex]).erros.length === 0, "exemplo de pacote do API.md é válido");

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTODOS OS TESTES PASSARAM");
process.exit(falhas ? 1 : 0);
