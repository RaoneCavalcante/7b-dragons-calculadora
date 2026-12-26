// Portado de src/v3/test4.js (v4) por tools/legacy/port-tests.mjs — corpo original; require resolvido por ./shim.mjs.
import { criarRequire, DIR_API } from "./shim.mjs";
const require = criarRequire(); const __dirname = DIR_API;
// Testes v4 — regras do personagem genérico (qualquer classe/nível), saneamento, Tela C, Damage, conjuntos.
// Origem: qa/testes_propostos.js (ajustado às APIs finais) + testes do plano v14.
// Uso: node src/v3/test4.js
const P = __dirname + "/";
const Catalogo = require(P + "catalog.js"), M = require(P + "engine3.js");
const PES = require(P + "pesquisa3.js"), NOVOS = require(P + "novos_dez2026.js"), HIST = require(P + "historico.js");
const cat = Catalogo.criarCatalogo([require(P + "data3.js"), PES]);
const catN = Catalogo.criarCatalogo([require(P + "data3.js"), PES, HIST.PACOTE_HIST_A, HIST.PACOTE_HIST_B, NOVOS]);
// Igual ao BASE_PADRAO da interface (app4.js).
const BASE = { attr:{ Str:0, Ess:0, Wis:0, Con:0, Dex:0 }, Life:0, Vital:-12, CKDmg:0, Def:0, CKDef:0, AR:0, CKAR:0, Dodge:0, CKDodge:0, Crit:0, CritDmg:0, CritDef:0, WD:0, AbsHP:0, AbsVE:0, PvpDef:0, BlockC:0, CKReflDown:0 };
const Z = () => ({ Str:Array(10).fill(0), Ess:Array(10).fill(0), Wis:Array(10).fill(0), Con:Array(10).fill(0), Dex:Array(10).fill(0) });
const B = (x = {}) => ({ v:3, nivel:0, chi:{ Str:8, Ess:8, Wis:8, Con:8, Dex:8 }, slots:{}, orn:{}, elixir:Z(), band:{}, guardian:{ pet:"none", skills:[] }, comrade:{ Res:[0,0,0,0] }, refino:{}, scroll:{}, ...x });
// Caminho da interface: toda build passa pelo saneamento antes do motor.
const san = b => M.sanearBuild(Catalogo.migrarBuild(b)).build;
const calc = (b, c = cat) => M.calcular(san(b), c, BASE);
const calcCru = (b, c = cat) => M.calcular(b, c, BASE);
let falhas = 0, n = 0; const ok = (c, msg) => { n++; console.log(c ? "  ✔" : "  ✖", msg); if (!c) falhas++; };
const igual = (r, exp) => Object.entries(exp).every(([k, v]) => Math.abs(r[k] - v) < 1e-6);
const semExc = f => { try { return { v:f() }; } catch (e) { return { e:e.message }; } };

console.log("[7.1] Personagem vazio por nível");
ok(igual(calc(B()).r, { Life:160, Vital:120, Dmg:24, AR:120, Def:48, Dodge:80, CKDmg:24, CKAR:120, CKDef:48, CKDodge:80, Crit:0, CritDmg:0, AbsHP:0 }), "nível 0 = 160/120/24/120/48/80/24/120/48/80");
ok(igual(calc(B({ nivel:126 })).r, { Life:180, Vital:194, Dmg:132.66, AR:120, Def:56, Dodge:88, CKDmg:41, CKAR:140, CKDef:72, CKDodge:104 }), "nível 126 = metade da interpolação");
const r252 = calc(B({ nivel:252 })).r;
ok(igual(r252, { Life:200, Vital:268, Dmg:241.32, AR:120, Def:64, Dodge:96, CKDmg:58, CKAR:160, CKDef:96, CKDodge:128 }), "nível 252 = tabela medida");
ok(JSON.stringify(calcCru(B({ nivel:400 })).r) === JSON.stringify(r252), "motor: nível 400 = nível 252");
ok(san(B({ nivel:400 })).nivel === 255 && san(B({ nivel:255 })).nivel === 255 && JSON.stringify(calcCru(B({ nivel:255 })).r) === JSON.stringify(r252) && san(B({ nivel:-3 })).nivel === 0 && san(B({ nivel:"abc" })).nivel === 0 && san(B({ nivel:"120" })).nivel === 120, "saneamento: nível 400→255 (máximo do jogo), 255 = tabela do 252, −3→0, 'abc'→0, '120'→120");
ok(M.chiTotalNivel(0) === 50 && M.chiTotalNivel(1) === 54 && M.chiTotalNivel(13) === 104 && M.chiTotalNivel(252) === 1098 && M.chiTotalNivel(255) === 1112 && M.chiTotalNivel(999) === 1112, "Chi total por nível: 0→50, 13→104, 252→1.098 (= 8+60+295+345+390 do personagem de referência), 255→1.112");
ok(M.convPara(-5).LifeCon === 20 && M.convPara("abc").LifeCon === 20 && M.convPara(999).LifeCon === 25, "convPara: negativo/texto = nível 0; acima de 252 = 252");
const sn = B(); delete sn.nivel;
ok(calcCru(sn).r.Life === 200, "motor: build sem 'nivel' (calibração/antiga) usa a tabela 252");
ok(san(sn).nivel === 0 && calc(sn).r.Life === 160, "interface: build sem 'nivel' é gravada com nivel 0 (Life 160), igual ao que a tela mostra");

console.log("[7.2] Chi e elixir");
const sc = B(); delete sc.chi;
ok(calc(sc).r.Life === 160, "build sem 'chi' usa os 8 fixos");
ok(calc(B({ chi:{ Str:8, Ess:8, Wis:8, Con:0, Dex:8 } })).tot.Con === 8, "Chi < 8 vindo de importação sobe para 8");
ok(san(B({ chi:{ Str:"1.000", Ess:99999, Wis:8, Con:8, Dex:8 } })).chi.Str === 1000 && san(B({ chi:{ Str:8, Ess:99999, Wis:8, Con:8, Dex:8 } })).chi.Ess === 9999, "Chi '1.000' = 1000; Chi acima de 9999 = 9999");
const em = Z(); em.Con = [2,3,4,5,6,6,6,6,7,10]; em.Dex = [2,3,4,5,6,6,6,6,7,10];
const rm = calc(B({ elixir:em }));
ok(rm.tot.Con === 63 && rm.r.Life === 1260 && rm.r.AR === 945 && rm.r.Def === 323 && rm.r.Dodge === 630, "elixir básico todo no máximo (+55): Con 63 → Life 1.260, AR 945, Def 323, Dodge 630");
ok(M.ELIXIR_MAX.reduce((a, b) => a + b, 0) === 55, "máximos do básico somam 55");
const ep = Z(); ep.Wis[0] = 500; ep.Wis[1] = 500;
const rp = calc(B({ elixir:ep, elixirP:{ Wis:[true, true, false, false, false, false, false, false, false, false] }, chi:{ Str:8, Ess:8, Wis:100, Con:8, Dex:8 } }));
ok(rp.tot.Wis === 1100 && rp.r.CKDmg === 3300 && rp.r.CKDef === 1140, "premium 500+500 com Chi Wis 100: Wis 1.100 → CK Dmg 3.300, CK Def 1.140");
const eb = Z(); eb.Con[0] = 99999;
ok(calc(B({ elixir:eb })).tot.Con === 8 + 2, "elixir básico 99.999 (importação) é limitado ao máximo do nível (+2)");
ok(calc(B({ elixir:eb, elixirP:{ Con:[true,false,false,false,false,false,false,false,false,false] } })).tot.Con === 8 + 500, "premium 99.999 (importação) é limitado a +500");
const en = Z(); en.Con[0] = -500;
ok(calc(B({ elixir:en })).tot.Con === 8 - 99, "elixir básico −500 (importação) é limitado a −99");
const el = Z(); el.Str[0] = 500; el.Str[1] = 400;
const sl = san(B({ elixir:el }));
ok(sl.elixirP.Str[0] && sl.elixirP.Str[1] && sl.elixir.Str[0] === 500 && sl.elixir.Str[1] === 400, "build antiga sem marca de premium: 500/400 viram premium (não são cortados para +2/+3)");
const ex = Z(); ex.Str[3] = "5"; ex.Str[4] = 2.6; ex.Str[5] = "abc";
const sx = san(B({ elixir:ex }));
ok(sx.elixir.Str[3] === 5 && sx.elixir.Str[4] === 3 && sx.elixir.Str[5] === 0, "elixir em texto vira número; decimal arredonda; texto inválido = 0");

console.log("[7.3] Comrade / Band vindos de texto");
ok(calcCru(B({ comrade:{ Res:["100", 0, 0, 0] } })).r.Yin === 100 && calc(B({ comrade:{ Res:["100", 0, 0, 0] } })).r.Yin === 100, "Comrade '100' (texto) = 100 (antes concatenava → 10.000)");
ok(san(B({ comrade:{ Res:[-5, 9999999, "x", 3] } })).comrade.Res.join() === "0,999999,0,3", "Comrade limitado a 0..999.999");
if (cat.band[0]) {
  ok(!calcCru(B({ band:{ [cat.band[0].id]:50 } })).fontes.some(f => /×50/.test(f.origem)), "motor: Band ×50 limitada a 5");
  ok(san(B({ band:{ [cat.band[0].id]:50 } })).band[cat.band[0].id] === 5, "saneamento: Band 0..5");
}

console.log("[7.4] Arma: Damage coerente com o painel de refino (scroll padrão)");
const lan = B({ slots:{ arma:"spear" } }), lan2 = B({ slots:{ arma:"spear" }, scroll:{ arma:2 } });
const er = M.estadoRefino(lan, cat).find(e => e.slot === "arma");
ok(er.total === 20, "lança recém-equipada aparece como +18 +2 = +20");
ok(Math.abs(calc(lan).r.DmgMax - calc(lan2).r.DmgMax) < 1e-6, "Damage da lança sem scroll salvo = com scroll 2 (scroll de referência)");
ok(Math.abs(calc(lan2).r.DmgMax - 145195.2) < 0.5, `Damage máx. da lança no nível 0 ≈ 145.195 (${calc(lan2).r.DmgMax.toFixed(1)})`);
for (const rf of [17.5, "abc", 25, -3]) {
  const t = semExc(() => calcCru(B({ slots:{ arma:"spear" }, refino:{ arma:rf } })).r.Dmg);
  ok(!t.e && Number.isFinite(t.v), `motor: refino.arma=${JSON.stringify(rf)} não derruba o cálculo${t.e ? " (" + t.e + ")" : ""}`);
  const t2 = semExc(() => calc(B({ slots:{ arma:"spear" }, refino:{ arma:rf } })).r.Dmg);
  ok(!t2.e && Number.isFinite(t2.v), `saneado: refino.arma=${JSON.stringify(rf)} ok`);
}
// Scroll +1 (dez/2026): o jogo tem Scroll +1 (+18 → +19) e Scroll +2 (+18 → +20).
const dmgS = sc => calcCru(B({ slots:{ arma:"spear" }, refino:{ arma:18 }, scroll:{ arma:sc } }));
const s0 = dmgS(0).r.DmgMax, s1 = dmgS(1).r.DmgMax, s2 = dmgS(2).r.DmgMax;
const spear = cat.item("spear"), Fb = s0 - spear.dano_max * (1 + dmgS(0).r.WD / 100 + M.REF_ARMA_DANO[18][0]);
ok(s0 < s1 && s1 < s2, `scroll 0 < 1 < 2 no Damage (${s0.toFixed(0)} < ${s1.toFixed(0)} < ${s2.toFixed(0)})`);
ok(Math.abs(s1 - (Fb + spear.dano_max * (1 + dmgS(1).r.WD / 100 + M.REF_ARMA_DANO[19][0]))) < 1e-6, "+18 com Scroll +1 = +19: usa REF_ARMA_DANO[19]");
ok(M.estadoRefino(B({ slots:{ arma:"spear" }, refino:{ arma:18 }, scroll:{ arma:1 } }), cat).find(e => e.slot === "arma").total === 19, "estadoRefino: +18 + Scroll +1 = +19");
ok(M.estadoRefino(B({ slots:{ arma:"spear" }, refino:{ arma:30 }, scroll:{ arma:9 } }), cat).find(e => e.slot === "arma").total === 20, "arma: refino 30 → +18 e scroll 9 → +2 (máximo +20)");
ok(san(B({ refino:{ arma:17.5, Hat:"abc", Boots:30, Deco:5 }, scroll:{ arma:1 } })).refino.arma === 18 && san(B({ refino:{ Hat:"abc" } })).refino.Hat === undefined && san(B({ refino:{ Boots:30 } })).refino.Boots === 15 && san(B({ scroll:{ arma:1 } })).scroll.arma === 1 && san(B({ scroll:{ arma:"7" } })).scroll.arma === 2, "saneamento do refino: 17.5→18, 'abc'→(referência do item), roupa 30→15, scroll 1 fica 1, 7→2");
ok(M.sanearBuild(B({ slots:{ Hat:"ds_hat" }, refino:{ Hat:18 } }), cat).build.refino.Hat === 15 && M.definirRefino(B({ slots:{ Hat:"ds_hat" } }), "Hat", 18).refino.Hat === 15 && M.definirRefino(B({ slots:{ arma:"spear" } }), "arma", 18, 1).scroll.arma === 1, "roupa: refino limitado a +15 (saneamento e definirRefino); arma aceita Scroll +1");
ok(M.estadoRefino(B({ slots:{ Hat:"ds_hat" }, refino:{ Hat:18 } }), cat).find(e => e.slot === "Hat").nivel === 15, "estadoRefino: roupa com refino 18 aparece como +15");
ok(Catalogo.validarPacote({ formato:"calc9d-pacote", id:"t", versao:"1", itens:[{ id:"a", nome:"A", tipo:"Hat", refino_ref:16 }] }).erros.some(e => /refino_ref/.test(e.caminho)) && Catalogo.validarPacote({ formato:"calc9d-pacote", id:"t", versao:"1", itens:[{ id:"a", nome:"A", tipo:"arma", subtipo:"Spear", refino_ref:18, scroll_ref:1 }] }).ok, "pacote: roupa +16 = erro; arma +18 com scroll_ref 1 = ok");

console.log("[7.5] Percentuais e limites");
const pk = Catalogo.novoPacote("qa", "qa", { depende:["base"] });
pk.itens = [{ id:"qa_ar", nome:"QA AR", tipo:"Bag", par:"12", ef:{ ARPct:10, CKARPct:10 } }, { id:"qa_cap", nome:"QA cap", tipo:"Bag", par:"12", ef:{ AtkSpd:150, MoveSpd:200, Cooldown:80, CastTime:-80, CC:300 } },
  { id:"qa_pct", nome:"QA pct", tipo:"Bag", par:"34", ef:{ AttrPct:50 } }, { id:"qa_dmg", nome:"QA dmg", tipo:"Bag", par:"34", ef:{ DmgFlat:1000 } }, { id:"qa_cd", nome:"QA cd", tipo:"Bag", par:"34", ef:{ Cooldown:-30, CastTime:-30 } }];
const c2 = Catalogo.criarCatalogo([require(P + "data3.js"), pk]);
const rAR = calc(B({ slots:{ Bag1:"qa_ar" } }), c2).r;
ok(Math.round(rAR.AR) === 132 && Math.round(rAR.CKAR) === 132, "Attack Rate +10% e CK Atk Rate +10% sobre o valor do próprio personagem: 120 → 132");
const rAR2 = calc(B({ slots:{ Bag1:"qa_ar" }, nivel:252, chi:{ Str:8, Ess:8, Wis:8, Con:8, Dex:108 } }), c2).r;
// v14b: no 252 são 15 AR/Dex e 20 CK AR/Dex (os 16,5/22 antigos já traziam a Jacket/Wristbands 10% do personagem de referência).
ok(Math.abs(rAR2.AR - 1.1 * 15 * 108) < 1e-6 && Math.abs(rAR2.CKAR - 1.1 * 20 * 108) < 1e-6, "AR% no nível 252 com Dex 108: 15×108×1,1 = 1.782; CK AR 20×108×1,1 = 2.376");
const legado = B({ slots:{ Bag1:"qa_ar" } }); delete legado.nivel;
ok(Math.abs(calcCru(legado, c2).r.AR - 1.1 * 15 * 8) < 1e-6, "build sem 'nivel' usa a MESMA regra (sem constante 55.890): 15×8×1,1 = 132");
const pk2 = JSON.parse(JSON.stringify(pk)); pk2.id = "qa-ar2"; pk2.itens = [{ id:"qa_ar", nome:"QA AR", tipo:"Bag", par:"12", ef:{ ARPct:10, CKARPct:10 } }, { id:"qa_fixo", nome:"QA fixo", tipo:"Bag", par:"34", ef:{ AR:1000, CKAR:2000, Dex:100 } }];
const c3 = Catalogo.criarCatalogo([require(P + "data3.js"), pk2]), rF = calc(B({ slots:{ Bag1:"qa_ar", Bag3:"qa_fixo" } }), c3).r;
ok(Math.abs(rF.AR - (15 * 108 * 1.1 + 1000)) < 1e-6 && Math.abs(rF.CKAR - (15 * 108 * 1.1 + 2000)) < 1e-6, "% vale sobre o Dex do item (+100) mas NÃO sobre as linhas fixas de AR (+1.000) / CK AR (+2.000)");
const rc = calc(B({ slots:{ Bag1:"qa_cap" } }), c2).r;
ok(rc.AtkSpd === 100 && rc.MoveSpd === 125 && rc.Cooldown === 50 && rc.CC === 100, "limites: Atk Speed 100, Move 125, Cooldown 50, CC 100");
ok(rc.CastTime === 0, "Cast Time não fica negativo (−80 → 0)");
const rcd = calc(B({ slots:{ Bag3:"qa_cd" } }), c2).r;
ok(rcd.CastTime === 0 && rcd.Cooldown === 0, "Cooldown e Cast Time: piso 0");
const rA = calc(B({ slots:{ Bag3:"qa_pct" }, chi:{ Str:100, Ess:8, Wis:8, Con:8, Dex:8 }, elixir:(() => { const e = Z(); e.Str = [2,3,4,5,6,6,6,6,7,10]; return e; })() }), c2);
ok(rA.verde.Str === 100 + Math.floor(0.5 * 155) && rA.tot.Str === 100 + 77 + 55, "AttrPct 50% sobre Chi + elixir: Str verde 177, total 232");

console.log("[7.6] Damage físico");
ok(calc(B({ slots:{ Bag3:"qa_dmg" } }), c2).r.Dmg === 24 + 1000, "'Damage (físico)' (DmgFlat) entra no Damage: 24 + 1.000");
const bra = calc(B({ slots:{ arma:"dz26_dcloud_bracer" } }), catN).r, sem = calc(B(), catN).r;
ok(bra.DmgArmaCK && !bra.DmgArmaSemDados && bra.Dmg === sem.Dmg && bra.DmgMax === sem.DmgMax, "Bracer (dano_tipo ck) não entra no Damage físico");
const lan3 = calc(B({ slots:{ arma:"dz26_dcloud_spear" } }), catN).r;
ok(!lan3.DmgArmaCK && !lan3.DmgArmaSemDados && Math.abs(lan3.DmgMax - (sem.DmgMax + 13601)) < 1e-6, "lança nova (dano físico cadastrado) entra no Damage: +13.601 no máximo (nível 0, +0)");
const semDano = catN.itens.find(i => i.tipo === "arma" && !i.dano_max);
if (semDano) { const r = calc(B({ slots:{ arma:semDano.id } }), catN).r; ok(r.DmgArmaSemDados && Number.isFinite(r.Dmg), `arma sem dano cadastrado (${semDano.nome}): marca DmgArmaSemDados e mostra o resto do Damage`); }
ok(catN.armasPorSubtipo().Gloves?.length >= 3, "subtipo 'Gloves' das armas novas existe no catálogo");

console.log("[7.7] Conjuntos: peças distintas");
const setBag = cat.item("red_bag1")?.set;
if (setBag) {
  const r1 = calc(B({ slots:{ Bag1:"red_bag1" } })), r2 = calc(B({ slots:{ Bag1:"red_bag1", Bag2:"red_bag1" } }));
  const p1 = r1.setsAtivos.find(s => s.id === setBag), p2 = r2.setsAtivos.find(s => s.id === setBag);
  ok(p2 && p2.pecas === 1 && p2.ativas === p1.ativas, `mesma bag em Bag1 e Bag2 conta 1 peça (${p2 && p2.pecas} peça, ${p2 && p2.ativas} linhas)`);
  ok(r2.avisos.some(a => /mais de uma vez/.test(a)), "aviso de peça repetida");
}
const rel = cat.itens.filter(i => i.tipo === "Relic" && i.set);
if (rel.length) { const it = rel[0]; const r = calc(B({ slots:{ R1:it.id, R2:it.id, R3:it.id } })); ok(r.setsAtivos.find(s => s.id === it.set).pecas === 1, `relic repetida 3× (${it.nome}) conta 1 peça`); }

console.log("[7.8] Tela C sem nada equipado (foto dos pontos)");
const c100 = B({ chi:{ Str:8, Ess:8, Wis:8, Con:100, Dex:8 } });
ok(calc(c100).r.Life === 2000, "Chi Con 100 sem Tela C: Life 2.000");
const tc = { valores:{ Life:5000 }, foto:M.fotoDe(san(c100)) };
const baseTC = M.baseComTelaC(BASE, tc, cat);
ok(M.calcular(san(c100), cat, baseTC).r.Life === 5000, "Tela C Life 5.000 com Con 100: Life 5.000");
const c200 = B({ chi:{ Str:8, Ess:8, Wis:8, Con:200, Dex:8 } });
ok(M.calcular(san(c200), cat, baseTC).r.Life === 7000, "com a Tela C preenchida, Con 100 → 200 sobe a Life pela conversão: 7.000");
const e10 = Z(); e10.Con[9] = 10;
ok(M.calcular(san({ ...c200, elixir:e10 }), cat, baseTC).r.Life === 7200, "+ elixir Con L10 = 10: 7.200");
ok(M.calcular(san(c100), cat, baseTC).r.Vital === calc(c100).r.Vital, "campo vazio da Tela C usa a estimativa da calculadora");
const ref252 = B({ nivel:252, chi:{ Str:8, Ess:8, Wis:8, Con:345, Dex:8 } });
const b252 = M.baseComTelaC(BASE, { valores:{ Life:46515 }, foto:M.fotoDe(san(ref252)) }, cat);
ok(M.calcular(san({ ...ref252, chi:{ ...ref252.chi, Con:390 } }), cat, b252).r.Life === 46515 + 45 * 25, "nível 252: +45 Con com Tela C = +1.125 de Life");
const bandId = cat.band.find(b => b.ef && b.ef.Life)?.id;
if (bandId) {
  const comBand = B({ band:{ [bandId]:1 } }); const tb = M.baseComTelaC(BASE, { valores:{ Life:3000 }, foto:M.fotoDe(san(comBand)) }, cat);
  ok(M.calcular(san(comBand), cat, tb).r.Life === 3000, "Band ativa na hora da Tela C não conta duas vezes");
}
ok(M.sanearTelaC({ valores:{ Life:-3, Vital:"141.590" } }).valores.Life === undefined && M.sanearTelaC({ valores:{ Vital:"141.590" } }).valores.Vital === 141590, "Tela C recusa negativo e aceita '141.590'");
ok(M.sanearTelaC({ Life:5000 }).valores.Life === 5000 && M.sanearTelaC({ Life:5000 }).foto === null, "formato antigo (só valores) é lido; sem foto não altera a base");
const exp = Catalogo.exportarEstado({ atual:san(c100), sim:san(c100), pacotes:[], telaC:tc });
const imp = Catalogo.importarTexto(exp);
ok(imp.ok && imp.estado.telaC && imp.estado.telaC.valores.Life === 5000 && imp.estado.telaC.foto.chi.Con === 100, "Tela C vai na exportação e volta na importação (com a foto)");

console.log("[7.9] Saneamento na importação");
const suja = { v:3, nome:"x", slots:{ arma:"spear" }, refino:{ arma:"abc" }, scroll:{ arma:"2" }, elixir:{ Str:["1.000", "x", 3] }, elixirP:{ Str:[true] }, chi:{ Con:"1.000" }, comrade:{ Res:["100"] }, band:{ x:50 }, nivel:"300", guardian:null };
const ri = Catalogo.importarTexto(JSON.stringify(suja));
const t9 = semExc(() => M.sanearBuild(ri.build, cat));
ok(ri.ok && !t9.e, "build suja importada não lança exceção");
const b9 = t9.v.build;
ok(b9.nivel === 255 && b9.chi.Con === 1000 && b9.chi.Str === 8 && b9.elixir.Str[0] === 500 && b9.elixir.Str[1] === 0 && b9.elixir.Str[2] === 3 && b9.elixir.Str.length === 10 && b9.elixirP.Wis.length === 10, "nível 300→255, Chi '1.000'→1000, premium '1.000'→500, elixir 10 posições");
ok(b9.comrade.Res.join() === "100,0,0,0" && b9.band.x === 5 && b9.scroll.arma === 2 && b9.refino.arma === undefined && b9.guardian.pet === "none", "Comrade numérico, Band 5, scroll '2'→2, refino 'abc' → referência, guardian padrão");
ok(Number.isFinite(M.calcular(b9, cat, BASE).r.DmgMax), "e calcula sem erro");
for (const lixo of [null, 42, "texto", [], { elixir:"x", chi:[1,2], comrade:"y", slots:[] }]) { const t = semExc(() => M.calcular(M.sanearBuild(lixo).build, cat, BASE)); ok(!t.e, `sanearBuild(${JSON.stringify(lixo)}) não quebra`); }

console.log("[7.10] Números digitados (padrão brasileiro)");
const L = M.lerNumero;
ok(L("141.590") === 141590 && L("1.000") === 1000 && L("141,590") === 141590 && L("1.234.567") === 1234567, "'141.590' = 141590, '1.000' = 1000, '1.234.567' = 1234567");
ok(L("2,5") === 2.5 && L("−4") === -4 && L(" 12 ") === 12 && L("+7") === 7, "'2,5' = 2,5; '−4' = −4; espaços e '+'");
ok(Number.isNaN(L("")) && Number.isNaN(L("-")) && Number.isNaN(L("1e5")) && Number.isNaN(L("abc")) && M.lerInt("abc") === null, "vazio, '-', '1e5' e texto = inválido (mantém o valor anterior)");

console.log("[7.10b] Números em cada idioma (i18n): o mesmo texto vale o mesmo número em EN/PT/ES/VI");
const I18n = require(P + "i18n4.js");
ok(L("141,590") === 141590 && L("141.590") === 141590 && L("1,234,567") === 1234567 && L("1.234.567") === 1234567, "milhar com vírgula (EN) ou ponto (PT/ES/VI): 141,590 = 141.590 = 141590");
ok(L("1.5") === 1.5 && L("2,5") === 2.5 && L("0.125") === 0.125 && L("0,125") === 0.125 && L("12,3456") === 12.3456, "decimal com ponto (EN) ou vírgula (PT/ES/VI): 1.5, 2,5, 0.125 (zero à esquerda nunca é milhar)");
ok(L("1,234.5") === 1234.5 && L("1.234,5") === 1234.5 && L("-1,234.56") === -1234.56 && L("−1.234,56") === -1234.56, "os dois separadores: o último é o decimal (1,234.5 = 1.234,5 = 1234,5)");
ok([L("1.2.3"), L("1,23.4"), L("1,234,5"), L("1."), L("12.34.567"), L("1,2345.6")].every(Number.isNaN), "formatos tortos (1.2.3, 1,23.4, 1,234,5, 1.) = inválido, nunca um número errado");
ok(M.lerInt("141,590") === 141590 && M.lerInt("1.5") === 2 && M.lerInt("2,4") === 2, "lerInt arredonda depois de ler (1.5 → 2, 2,4 → 2)");
const VALS = [0, 7, 8, 55, 553, 999, 1000, 1112, 9999, 12345, 141590, 999999, 1234567, -4, -99, -990, 0.5, 1.5, 2.25, 0.125, 1.125, 12.5, 180, 1234.5, -12.75];
for (const lg of ["en", "pt", "es", "vi"]) {
  I18n.usar(lg);
  const ruins = VALS.filter(v => L(I18n.fmtCampo(v)) !== v), ruinsFmt = VALS.filter(v => Number.isInteger(v) && L(I18n.fmt(v)) !== v);
  ok(!ruins.length && !ruinsFmt.length, `${lg}: todo número mostrado num campo volta igual ao ser lido (${VALS.length} valores${ruins.length || ruinsFmt.length ? "; falhou: " + [...ruins, ...ruinsFmt].map(v => v + "→" + I18n.fmtCampo(v)).join(", ") : ""})`);
}
I18n.usar("en"); ok(I18n.fmt(1234567) === "1,234,567" && I18n.fmtP(3690.5) === "3690.5", "EN: 1,234,567 e 3690.5%");
I18n.usar("pt"); ok(I18n.fmt(1234567) === "1.234.567" && I18n.fmtP(3690.5) === "3690,5", "PT: 1.234.567 e 3690,5%");
I18n.usar("es"); ok(I18n.fmt(1234567) === "1.234.567" && I18n.fmt(1234) === "1.234", "ES: 1.234.567 (e 1.234 com 4 dígitos)");
I18n.usar("vi"); ok(I18n.fmt(1234567) === "1.234.567", "VI: 1.234.567");
// Dicionário: as 4 línguas têm todas as chaves, nada vazio, e as mesmas variáveis {x} em cada tradução.
const D = I18n.D, vars = s => [...String(s).matchAll(/\{(\w+)(?:\||\})/g)].map(m => m[1]).sort().join(",");
const chaves = Object.keys(D.en), probs = [];
for (const k of chaves) for (const lg of ["pt", "es", "vi"]) { if (typeof D[lg][k] !== "string" || !D[lg][k].trim()) probs.push(lg + ":" + k + " vazio"); else if (vars(D[lg][k]) !== vars(D.en[k])) probs.push(lg + ":" + k + " variáveis " + vars(D[lg][k]) + " ≠ " + vars(D.en[k])); }
ok(!probs.length && ["pt", "es", "vi"].every(lg => Object.keys(D[lg]).length === chaves.length), `dicionário: ${chaves.length} chaves × 4 idiomas, sem lacunas e com as mesmas variáveis${probs.length ? " — " + probs.slice(0, 5).join("; ") : ""}`);
I18n.usar("vi"); ok(I18n.t("cx.t.achei5", { n:1 }).includes("1 số") && I18n.t("st.trocas", { n:3 }) === "3 thay đổi", "VI: plural/interpolação");
I18n.usar("en"); ok(I18n.t("cx.t.achei5", { n:1 }).startsWith("Found 1 number.") && I18n.t("cx.t.achei5", { n:2 }).startsWith("Found 2 numbers.") && I18n.t("bag.nItens", { n:1234 }) === "1,234 items", "EN: plural (1 number / 2 numbers) e número formatado no plural");
I18n.usar("pt"); ok(I18n.t("st.trocas", { n:1 }) === "1 troca" && I18n.t("st.trocas", { n:2 }) === "2 trocas" && I18n.nomeDados("Ring of Bingwu (bônus próprio)") === "Ring of Bingwu (bônus próprio)", "PT: plural e nomes dos dados intactos");
I18n.usar("es"); ok(I18n.nomeDados("[Mystic Sea] Black Iron Scale (Vagabond M, 5 peças)") === "[Mystic Sea] Black Iron Scale (Vagabond M, 5 piezas)" && I18n.nomeDados("Pirate Costume (bônus)") === "Pirate Costume (bono)", "ES: anotações em português nos nomes dos dados são traduzidas só na exibição");
I18n.usar("en"); ok(I18n.efNome("CritDmg", M.EFEITOS) === "Critical Damage %" && I18n.efNome("Life", M.EFEITOS) === "Max Life", "nomes de efeito: EN usa o nome do jogo; os que já são do jogo ficam iguais");
const efPt = Object.keys(M.EFEITOS).filter(k => /[ãçéíóúâêôõ]|\b(Todos|Dano|Reflete|Absorve|Refinamento|Criação)\b/.test(M.EFEITOS[k]) && !D.en["ef." + k]);
ok(!efPt.length, "todo efeito com nome em português tem nome em inglês" + (efPt.length ? ": " + efPt.join(", ") : ""));
I18n.usar("en");

console.log("[7.11] Modo 'Só o total'");
for (const T of [-150, -5, 0, 30, 55, 56, 553, 1000, 5000]) { const d = M.distribuirTotal(T); const s = d.elixir.reduce((a, b) => a + b, 0); const okFaixa = d.elixir.every((v, i) => d.elixirP[i] ? v >= 1 && v <= 500 : v >= -99 && v <= M.ELIXIR_MAX[i]); ok(s === T && okFaixa, `total ${T} → soma ${s}, todos os níveis dentro da faixa`); }
ok(M.distribuirTotal(6000).total === 5000 && M.distribuirTotal(-5000).total === -990, "total limitado a −990..5000");
const dt = M.distribuirTotal(553); ok(dt.elixirP[0] && dt.elixir[0] === 500 && dt.elixirP.filter(Boolean).length === 1, "553 = premium 500 no L1 + resto no máximo");

console.log("[7.12] Sealed Extension (Unsealed Beads)");
{
  const PK = require(P + "data3.js"), catR = Catalogo.criarCatalogo([PK, PES]), baseR = M.calibrarCatalogo(catR);
  const REF = JSON.parse(JSON.stringify(catR.calibracao.build));
  const SLOTS18 = ["Belonging1", "Belonging2", ...Array.from({ length:16 }, (_, i) => "R" + (i + 1))];
  const ITENS18 = SLOTS18.map(s => catR.item(REF.slots[s]));
  ok(ITENS18.every(it => it.sealed_max === 6) && catR.itens.filter(it => it.sealed_max === 6).length >= 18, "catálogo: os 18 relics/belongings do personagem de referência têm sealed_max 6");
  ok(SLOTS18.every(s => REF.sealed[s].lines.length === 6 && REF.sealed[s].lines.every(l => l.opt === "yin_pct" && l.grade === "highest" && l.val === 7)), "build de referência (calibração) traz 18 × 6 [Highest] Yin Damage 7%");
  const semB = JSON.parse(JSON.stringify(REF)); delete semB.sealed;
  const rc = M.calcular(REF, catR, baseR), rs = M.calcular(semB, catR, baseR);
  const numKeys = Object.keys(rs.r).filter(k => typeof rs.r[k] === "number");
  const difC = numKeys.filter(k => rc.r[k] !== rs.r[k]);
  ok(!difC.length && numKeys.length > 30 && ["Life", "CKDmg", "Dmg", "AR", "CKAR", "Yin"].every(k => numKeys.includes(k)), `PROVA: com 18×6 Yin 7% todos os ${numKeys.length} números da janela C ficam idênticos aos sem beads${difC.length ? " — mudou: " + difC.join(",") : ""}`);
  ok(ATR_IGUAIS(rc, rs), "PROVA: atributos (verde/elixir/total) idênticos com e sem beads");
  ok(rc.r.combate.YinDmgPct === 756 && !rs.r.combate.YinDmgPct, "r.combate.YinDmgPct = 756 (18 × 6 × 7) e 0 sem beads");
  ok(Math.round(rc.r.CKDmg) === 1305931 && Math.round(rc.r.Life) === catR.calibracao.tela.Life, "build de referência com beads continua batendo a tela C (CK Dmg 1.305.931)");
  ok(JSON.stringify(M.calibrarCatalogo(catR)) === JSON.stringify(M.calibrar(semB, catR.calibracao.tela, catR)), "calibração igual com e sem as linhas de combate");
  // Opções que aparecem na janela C: somam como linha de item.
  const um = (opt, val, extra) => { const b = JSON.parse(JSON.stringify(semB)); b.sealed = { R1:{ lines:[{ opt, grade:"medium", val }] } }; if (extra) extra(b); return M.calcular(b, catR, baseR); };
  const fAR = 1 + (rs.S.ARPct || 0) / 100, pts = (rs.r.AR - (rs.S.AR || 0)) / fAR;
  const rAR = um("ar_pct", 6);
  ok(Math.abs(rAR.r.AR - (pts * (fAR + 0.06) + (rs.S.AR || 0))) < 1e-6 && rAR.r.AR > rs.r.AR, `Attack Rate 6% (bead): AR sobe ${Math.round(rAR.r.AR - rs.r.AR)} = 6% dos pontos próprios (regra do AR% do motor; linhas fixas de AR não multiplicam)`);
  const rCK = um("ck_rate", 5); const fCK = 1 + (rs.S.CKARPct || 0) / 100, ptsCK = (rs.r.CKAR - (rs.S.CKAR || 0)) / fCK;
  ok(Math.abs(rCK.r.CKAR - (ptsCK * (fCK + 0.05) + (rs.S.CKAR || 0))) < 1e-6, "Chi Kung Rate 5% (bead) = CK Atk Rate % sobre os pontos próprios");
  const rStr = um("str", 40);
  ok(rStr.verde.Str === rs.verde.Str + 40 && Math.abs(rStr.r.Def - rs.r.Def - 40 * M.CONV.DefStr) < 1e-6, "Strength +40 (bead): Str +40 e Defense +40×(4/3)");
  const rAll = um("all_attr", 10);
  ok(M.ATRIBUTOS.every(a => rAll.verde[a] === rs.verde[a] + 10), "All Attributes +10 (bead): +10 em cada atributo");
  const rSoul = um("res_soul", 3), fRes = 1 + rs.r.ResPct / 100;
  ok(Math.abs(rSoul.r.Soul - rs.r.Soul - 3 * fRes) < 1e-6 && rSoul.r.Yin === rs.r.Yin, `Soul Resistance +3 (bead): entra antes do ResPct (+3 × ${fRes.toFixed(2)})`);
  const rRes = um("res_all", 5);
  ok(M.RES.every(x => Math.abs(rRes.r[x] - rs.r[x] - 5 * fRes) < 1e-6), "All Resistance +5 (bead): +5 em cada resistência × ResPct");
  const rAbs = um("abs_life", 25);
  ok(Math.abs(rAbs.r.AbsHP - rs.r.AbsHP - 2.5) < 1e-9, "Absorb Life 25‰ (bead) = +2,5% Absorb HP");
  ok(Math.abs(um("crit_dmg", 4).r.CritDmg - rs.r.CritDmg - 4) < 1e-9 && Math.abs(um("phys_crit", 3).r.Crit - rs.r.Crit - 3) < 1e-9, "Damage in Critical Hit 4% e Physical Critical Rate 3% somam em Crit Damage/Crit Rate");
  ok(um("drop", 5).r.util.Drop === rs.r.util.Drop + 5, "Item Drop Rate 5% soma no Item Drop");
  const rLife = um("life_pct", 5);
  ok(rLife.S.LifePct === (rs.S.LifePct || 0) + 5 && rLife.r.Life === rs.r.Life && rLife.r.seladoNaoCalc.LifePct === 5, "Maximum Life 5% (bead): soma na chave LifePct (+5), que o motor ainda não calcula (Life igual; listado em 'não calculado')");
  const rYang = um("yang_pct", 7), dYang = numKeys.filter(k => rYang.r[k] !== rs.r[k]);
  ok(!dYang.length && rYang.r.combate.YangDmgPct === 7, "Yang Damage 7% (bead): só r.combate");
  // Secundária, slot vazio, item trocado.
  ok(!um("str", 40, b => { b.sealed = { arma2:{ lines:[{ opt:"str", val:40 }] } }; }).r.combate.x && um("str", 40, b => { b.sealed = { arma2:{ lines:[{ opt:"str", val:40 }] } }; }).verde.Str === rs.verde.Str, "Weapon 2 (secundária): Sealed Extension não conta");
  const eqT = M.equipar(REF, catR, "R1", "dd_orb").build;
  ok(!eqT.sealed.R1 && eqT.sealed.R2.lines.length === 6, "equipar outro item no slot apaga as linhas daquele slot (as dos outros ficam)");
  ok(!M.equipar(REF, catR, "R1", null).build.sealed.R1, "desequipar apaga as linhas do slot");
  const tr = M.simularTroca(REF, catR, baseR, "R1", "dd_orb");
  ok(tr.ok && M.calcular(tr.build, catR, baseR).r.combate.YinDmgPct === 714, "prévia de troca: tirar um relic com 6× Yin 7% → combate 756 → 714 (o ▼ do tooltip)");
  // Saneamento (importação)
  const sj = M.sanearBuild({ slots:{ R1:"dd_emblem", R2:"dd_orb", R3:"book", Hat:"ds_hat" }, sealed:{
    R1:{ lines:[{ opt:"yin_pct", grade:"highest", val:"7" }, { opt:"xxx", val:5 }, { opt:"str", grade:"super", val:"1.000" }, { opt:"ar_pct", val:-3 }, 5, null, { opt:"yin_pct", val:"7,5" }, { opt:"yin_pct", val:7 }, { opt:"yin_pct", val:7 }] },
    R2:{ max:9, lines:[{ opt:"gold", val:1e30 }] }, R3:{ max:"2", lines:[{ opt:"str", val:1 }, { opt:"str", val:2 }, { opt:"str", val:3 }] },
    R9:{ lines:[{ opt:"str", val:1 }] }, Hat:{ max:2, lines:[{ opt:"str", val:1 }, { opt:"str", val:1 }, { opt:"str", val:1 }] }, R4:"lixo" } }, catR);
  const L1 = sj.build.sealed.R1.lines;
  ok(L1.length === 6 && L1[0].val === 7 && L1[1].opt === "str" && L1[1].val === 500 && L1[1].grade === null && L1[2].val === 0 && L1[3].val === 7.5, "saneamento: opção desconhecida sai, '7' → 7, '7,5' → 7,5, Str 1000 → teto 500, negativo → 0, grau inválido → null, no máximo 6 linhas");
  ok(sj.build.sealed.R2.max === 6 && sj.build.sealed.R2.lines[0].val === 100, "saneamento: max 9 → 6 (o do item, 6, vence); valor 1e30 → teto da opção");
  ok(sj.build.sealed.R3.lines.length === 3, "item com sealed_max 6 ignora o max informado (2) do jogador");
  ok(!(sj.build.sealed.Hat && sj.build.sealed.Hat.lines && sj.build.sealed.Hat.lines.length), "roupa (Hat) não tem Sealed Extension: as linhas importadas saem");
  ok(!sj.build.sealed.R9 && !sj.build.sealed.R4 && sj.avisos.some(a => /Sealed Extension/.test(a)), "slot vazio e entrada inválida saem; avisos gerados");
  ok(M.sanearBuild({ sealed:"x" }).build.sealed === undefined && M.sanearBuild({}).build.sealed === undefined, "build sem beads / lixo: sem campo sealed (estado padrão)");
  ok(san(B()).sealed === undefined, "build nova: nenhuma linha selada");
  ok(Catalogo.validarPacote({ formato:"calc9d-pacote", id:"t", versao:"1", itens:[{ id:"a", nome:"A", tipo:"Relic", sealed_max:7 }] }).erros.some(e => /sealed_max/.test(e.caminho)) && Catalogo.validarPacote({ formato:"calc9d-pacote", id:"t", versao:"1", itens:[{ id:"a", nome:"A", tipo:"Relic", sealed_max:3 }] }).ok, "pacote: sealed_max 7 = erro; 3 = ok");
  // Ida e volta
  const txt = Catalogo.exportarEstado({ atual:REF, sim:REF, pacotes:[] }), imp = Catalogo.importarTexto(txt);
  const back = M.sanearBuild(Catalogo.migrarBuild(imp.estado.sim), catR).build;
  ok(JSON.stringify(back.sealed) === JSON.stringify(REF.sealed) && M.calcular(back, catR, baseR).r.combate.YinDmgPct === 756, "exportar/importar: Sealed Extension volta igual (756%)");
  const bimp = Catalogo.importarTexto(JSON.stringify(REF));
  ok(bimp.tipo === "build" && JSON.stringify(M.sanearBuild(bimp.build, catR).build.sealed) === JSON.stringify(REF.sealed), "build solta colada: Sealed Extension preservada");
  ok(Object.keys(M.SELADO).length === M.SELADO_LISTA.length && M.SELADO_LISTA.length === 39 && M.SELADO_LISTA.every(o => o[3] in M.EFEITOS), "39 opções (38 do guia + Defense %), todas com chave de efeito conhecida");
}
function ATR_IGUAIS(a, b) { return M.ATRIBUTOS.every(k => a.verde[k] === b.verde[k] && a.tot[k] === b.tot[k] && a.elix[k] === b.elix[k]); }

// ---- Regras confirmadas pelo usuário (dez/2026): beads só fora de armas/roupas, 4 graus, Highest elemental = 7% ----
{
  const M3 = require("./engine3.js");
  ok(["arma","arma2","Hat","Jacket","Pants","Boots","Wristbands"].every(s => M3.seladoMax({ slots:{ [s]:"x" }, sealed:{ [s]:{ max:6 } } }, null, s) === 0), "armas e roupas: 0 slots de Sealed Extension (mesmo se a build disser 6)");
  ok(JSON.stringify(M3.SELADO_GRAUS) === JSON.stringify(["lowest","low","medium","high","highest"]), "graus: Lowest (por garantia), Low, Medium, High, Highest");
  ok(["yin_pct","yang_pct","soul_pct","body_pct"].every(o => M3.SELADO_CONHECIDO[o + "|highest"] === 7), "Highest Yin/Yang/Soul/Body Damage = 7%");
  const bs = { slots:{ Hat:"x", R1:"y" }, sealed:{ Hat:{ max:6, lines:[{ opt:"yin_pct", grade:"highest", val:7 }] }, R1:{ max:6, lines:[{ opt:"yin_pct", grade:"lowest", val:7 }] } } };
  M3.sanearSelado(bs, null);
  ok(bs.sealed.R1.lines[0].grade === "lowest", "grau Lowest é aceito");
  ok(!bs.sealed.Hat, "saneamento (mesmo sem catálogo) tira linhas seladas de roupa");
}
// ---- Tipos com Sealed Extension (prints do jogo, dez/2026): só Relics e Belongings ----
{
  const sm = s => M.seladoMax({ slots:{ [s]:"x" }, sealed:{ [s]:{ max:6 } } }, null, s);
  ok(["arma","arma2","Hat","Jacket","Pants","Boots","Wristbands","Deco","Bag1","Bag2","Bag3","Bag4"].every(s => sm(s) === 0), "seladoMax = 0 para arma, roupas, Deco e Bags");
  ok(Array.from({ length:16 }, (_, i) => "R" + (i + 1)).every(s => sm(s) === 6) && sm("Belonging1") === 6 && sm("Belonging2") === 6, "seladoMax: Relic 1..16 e Belonging 1/2 seguem o máximo (6)");
  ok(M.seladoMax({ slots:{ R1:"dd_emblem" } }, cat, "R1") === 6 && M.seladoMax({ slots:{ Belonging1:"hohyang" } }, cat, "Belonging1") === 6 && M.seladoMax({ slots:{ Deco:"xmas_deco" } }, cat, "Deco") === 0, "catálogo: Relic e Earrings (Belonging) = 6; Deco = 0");
  const sj = M.sanearBuild({ slots:{ Deco:"xmas_deco", Bag1:"azure3", R1:"dd_emblem" }, sealed:{ Deco:{ max:6, lines:[{ opt:"yin_pct", grade:"highest", val:7 }] }, Bag1:{ lines:[{ opt:"yin_pct", val:7 }] }, R1:{ lines:[{ opt:"yin_pct", grade:"highest", val:7 }] } } }, cat).build;
  ok(!sj.sealed.Deco && !sj.sealed.Bag1 && sj.sealed.R1.lines.length === 1, "saneamento: linhas seladas de Deco e Bag saem; as do Relic ficam");
  const base0 = M.calcular(B({ slots:{ Deco:"xmas_deco" } }), cat, BASE).r.combate?.YinDmgPct || 0;
  ok((M.calcular(B({ slots:{ Deco:"xmas_deco" }, sealed:{ Deco:{ lines:[{ opt:"yin_pct", val:7 }] } } }), cat, BASE).r.combate?.YinDmgPct || 0) === base0, "motor: linha selada forçada na Deco não soma");
}

// ---- Slots de ornamento: arma, roupas e Deco têm 4 por padrão (pedido dez/2026; antes a Deco tinha 2) ----
{
  ok(["arma","Hat","Jacket","Pants","Wristbands","Boots","Deco"].every(s => M.ORN_QTD[s] === 4 && Catalogo.SLOT[s].orn === 4), "ORN_QTD e Catalogo.SLOT: 4 slots em arma, roupas e Deco");
  const b4 = M.normalizarBuild(B({ slots:{ Deco:"xmas_deco" }, orn:{ Deco:["orn_res", "orn_res", "orn_res", "orn_res", "orn_res"] } }), cat).build;
  ok(b4.orn.Deco.length === 4, "saneamento: Deco guarda até 4 ornamentos (o 5º sai)");
  const r0 = calc(B({ slots:{ Deco:"xmas_deco" } })), r4 = calc(B({ slots:{ Deco:"xmas_deco" }, orn:{ Deco:["orn_res", "orn_res", "orn_res", "orn_res"] } }));
  ok(Math.abs((r4.S.Res - r0.S.Res) - 4 * 2000) < 1e-6 && Math.abs((r4.S.YYSB || 0) - (r0.S.YYSB || 0) - 4 * 1000) < 1e-6, "motor: 4 ornamentos na Deco somam 4× (Res +8000, YYSB +4000)");
}

console.log("[slot] Escolha de slot no duplo clique / arrastar (Belonging 1–2, Relic 1–16, Bag 1–2 / 3–4)");
{
  const rel = catN.porTipo("Relic").map(i => i.id), bel = catN.porTipo("Belonging").map(i => i.id);
  const bag12 = catN.porTipo("Bag").filter(i => i.par === "12").map(i => i.id), bag34 = catN.porTipo("Bag").filter(i => i.par === "34").map(i => i.id);
  // simula a interface: equipar com escolherSlot e depois mover o alvo para o próximo vazio
  const eqDC = (b, id, alvo) => { const e = M.escolherSlot(b, catN, id, alvo); if (!e.ok) return { b, e, alvo }; const r = M.equipar(b, catN, e.slot, id); return { b:r.build, e, alvo:M.proximoVazio(r.build, e.slot) }; };
  let s = { b:B(), alvo:null };
  s = eqDC(s.b, rel[0], s.alvo); ok(s.e.slot === "R1" && s.alvo === "R2", "1ª relic → R1; alvo passa para R2");
  s = eqDC(s.b, rel[1], s.alvo); ok(s.e.slot === "R2" && s.b.slots.R1 === rel[0], "2ª relic → R2 (não substitui R1)");
  const d = M.escolherSlot(s.b, catN, rel[0], null); ok(!d.ok && d.motivo === "dup" && d.slot === "R1", "relic já equipada → recusa (dup em R1), não duplica");
  ok(!M.escolherSlot(s.b, catN, rel[0], "R5").ok, "duplicata recusada mesmo com outro slot escolhido");
  let b = B(); for (let i = 0; i < 16; i++) { s = eqDC(b, rel[i], null); b = s.b; }
  ok(Array.from({ length:16 }, (_, i) => b.slots["R" + (i + 1)] === rel[i]).every(Boolean) && s.alvo === null, "16 relics em sequência → R1…R16; sem vazio o alvo fica nulo");
  const c17 = M.escolherSlot(b, catN, rel[16], null); ok(!c17.ok && c17.motivo === "cheio", "17ª relic com tudo cheio e sem slot escolhido → recusa (não sobrescreve R1)");
  const c17b = M.escolherSlot(b, catN, rel[16], "R7"); ok(c17b.ok && c17b.slot === "R7", "17ª relic com R7 escolhido → substitui R7");
  let bb = B({ slots:{ R1:rel[0], R3:rel[1] } }); ok(M.escolherSlot(bb, catN, rel[2], null).slot === "R2" && M.proximoVazio(M.equipar(bb, catN, "R2", rel[2]).build, "R2") === "R4", "buraco em R2 é preenchido primeiro; depois segue para R4");
  ok(M.proximoVazio(B({ slots:{ R16:rel[0] } }), "R16") === "R1", "próximo vazio dá a volta (R16 → R1)");
  s = eqDC(B(), bel[0], null); const s2 = eqDC(s.b, bel[1], s.alvo); ok(s.e.slot === "Belonging1" && s2.e.slot === "Belonging2", "par de Belongings → Belonging1 e Belonging2");
  ok(!M.escolherSlot(s2.b, catN, bel[2], null).ok && M.escolherSlot(s2.b, catN, bel[2], null).motivo === "cheio", "3º Belonging com os 2 cheios → recusa");
  ok(M.escolherSlot(B(), catN, bag34[0], null).slot === "Bag3" && M.escolherSlot(B({ slots:{ Bag3:bag34[0] } }), catN, bag34[1], null).slot === "Bag4", "bags do par 3–4 → Bag3 depois Bag4");
  ok(M.escolherSlot(B({ slots:{ Bag3:bag34[0] } }), catN, bag12[0], "Bag3").slot === "Bag1", "bag do par 1–2 ignora alvo Bag3 (incompatível) → Bag1");
  ok(M.proximoVazio(B({ slots:{ Bag1:bag12[0] } }), "Bag1") === "Bag2" && M.proximoVazio(B({ slots:{ Bag1:bag12[0], Bag2:bag12[1] } }), "Bag2") === null, "próximo vazio não pula do par 1–2 para o 3–4");
  ok(M.escolherSlot(B({ slots:{ Hat:"x" } }), catN, catN.porTipo("Hat")[0].id, null).slot === "Hat" && M.escolherSlot(B(), catN, "spear", null).slot === "arma", "slot único (Hat, arma): igual a antes (troca)");
  const mv = M.moverSlot(B({ slots:{ R1:rel[0], R7:rel[1] }, sealed:{ R1:{ lines:[1] } } }), catN, "R1", "R7");
  ok(mv.ok && mv.troca && mv.build.slots.R7 === rel[0] && mv.build.slots.R1 === rel[1] && mv.build.sealed.R7 && !mv.build.sealed.R1, "arrastar R1 → R7 ocupado troca os dois (beads vão junto)");
  ok(!M.moverSlot(B({ slots:{ R1:rel[0] } }), catN, "R1", "Belonging1").ok, "arrastar relic para Belonging → recusa");
}

console.log(falhas ? `\n${falhas} de ${n} testes falharam` : `\nTODOS OS ${n} TESTES PASSARAM`);
process.exit(falhas ? 1 : 0);

