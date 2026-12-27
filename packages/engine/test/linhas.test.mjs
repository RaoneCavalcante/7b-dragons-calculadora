// Option Switch Runes (arma), [Addition] (roupas) e [High End] (+15): o que soma, onde e quando.
import { criarRequire, DIR_API } from "./shim.mjs";
const require = criarRequire(); const P = DIR_API + "/";
const Catalogo = require(P + "catalog.js"), M = require(P + "engine3.js");
const cat = Catalogo.criarCatalogo([require(P + "data3.js"), require(P + "pesquisa3.js")]);
let falhas = 0, n = 0; const ok = (c, msg) => { n++; console.log(c ? "  ✔" : "  ✖", msg); if (!c) falhas++; };
const BASE = { attr:{ Str:0, Ess:0, Wis:0, Con:0, Dex:0 }, Life:0, Vital:-12 };
const Z = () => ({ Str:Array(10).fill(0), Ess:Array(10).fill(0), Wis:Array(10).fill(0), Con:Array(10).fill(0), Dex:Array(10).fill(0) });
const B = (x = {}) => M.sanearBuild({ v:3, nivel:252, chi:{ Str:8, Ess:8, Wis:8, Con:8, Dex:8 }, slots:{}, orn:{}, elixir:Z(), band:{}, guardian:{ pet:"none", skills:[] }, comrade:{ Res:[0,0,0,0] }, refino:{}, scroll:{}, ...x }, cat).build;
const r = b => M.calcular(b, cat, BASE).r;

// Runas
const semR = B({ slots:{ arma:"spear" } }), comR = B({ slots:{ arma:"spear" }, runas:{ arma:{ lines:[{ opt:"crit_dmg", grade:"medium", val:30 }, { opt:"drop", grade:"highest", val:16 }] } } });
ok(Math.abs(r(comR).CritDmg - r(semR).CritDmg - 30) < 1e-9, "runa Crit Dmg 30% soma 30 no Crit Dmg");
ok(comR.runas.arma.lines.length === 2 && comR.runas.arma.lines[0].grade === "medium", "runas guardam opção, grau e valor");
const sete = B({ slots:{ arma:"spear" }, runas:{ arma:{ lines:Array(8).fill({ opt:"str", grade:"low", val:5 }) } } });
ok(sete.runas.arma.lines.length === M.RUNA_MAX, "no máximo 6 runas");
ok(!B({ slots:{ Hat:"ds_hat" }, runas:{ Hat:{ lines:[{ opt:"str", val:5 }] } } }).runas, "roupa não tem runas");
ok(!B({ runas:{ arma:{ lines:[{ opt:"str", val:5 }] } } }).runas, "sem arma equipada, as runas saem");
const absl = B({ slots:{ arma:"spear" }, runas:{ arma:{ lines:[{ opt:"abs_life", grade:"low", val:15 }] } } });
ok(Math.abs(r(absl).AbsHP - r(semR).AbsHP - 1.5) < 1e-9, "Absorb Life 15‰ = 1,5% (fator 0,1)");
ok(M.RUNA_CONHECIDO["phys_pct|high"] === 35 && M.RUNA_CONHECIDO["drop|highest"] === 16, "valores vistos nos prints ficam na tabela");

// [Addition]
const ad = B({ slots:{ Pants:"ds_pants" }, refino:{ Pants:15 }, adicao:{ Pants:{ lines:[{ opt:"con", val:20 }, { opt:"yang_dmg", val:70 }, { opt:"str", val:9 }] } } });
ok(ad.adicao.Pants.lines.length === 2 && !("grade" in ad.adicao.Pants.lines[0]), "[Addition]: 2 linhas, sem grau");
ok(!B({ slots:{ arma:"spear" }, adicao:{ arma:{ lines:[{ opt:"con", val:20 }] } } }).adicao, "arma não tem [Addition]");
const sAd = B({ slots:{ Pants:"ds_pants" }, refino:{ Pants:15 } });
ok(r(ad).Life > r(sAd).Life, `[Addition] Con +20 entra no cálculo (Life ${r(sAd).Life} → ${r(ad).Life})`);

// [High End]
const he15 = B({ slots:{ Hat:"ds_hat" }, refino:{ Hat:15 } }), he14 = B({ slots:{ Hat:"ds_hat" }, refino:{ Hat:14 } });
ok(Math.abs(r(he15).PvpDef - r(he14).PvpDef - 1.5) < 1e-9, "[High End] PVP 150/10000 só no +15");
ok(cat.item("ds_pants").ef.PvpDef === 30 && cat.item("ds_pants").high_end.PvpDef === 1.5, "Pants: PvP roxo 30 + [High End] 1,5");

// Troca, mover e limpar
let b = B({ slots:{ arma:"spear", Hat:"ds_hat" }, runas:{ arma:{ lines:[{ opt:"str", grade:"low", val:5 }] } }, adicao:{ Hat:{ lines:[{ opt:"life_pct", val:10 }] } } });
ok(!M.equipar(b, cat, "arma", "sword").build.runas, "trocar a arma apaga as runas da anterior");
ok(!M.equipar(b, cat, "Hat", null).build.adicao, "tirar a roupa apaga o [Addition]");
ok(!M.limparBuild(b, "ref").adicao && M.limparBuild(b, "ref").runas, "vassourinha Refine apaga [Addition], não as runas");
ok(!M.limparBuild(b, "armas").runas, "vassourinha Armas leva as runas");
ok(!M.limparBuild(b, "tudo").runas && !M.limparBuild(b, "tudo").adicao, "vassourinha Tudo zera runas e [Addition]");
// Listas de opções do [Addition] por linha: todas existem e incluem o que já vimos nos prints
ok(M.ADICAO_OPCOES.flat().every(id => M.OPCOES[id]) && ["life_pct","ar_pct","ck_rate","con","abs_life","all_attr","str","vital_pct","abs_vital"].every(id => M.ADICAO_OPCOES[0].includes(id)) && ["res_body","yang_dmg","wd_flat","res_yin"].every(id => M.ADICAO_OPCOES[1].includes(id)), "[Addition]: linha 1 e linha 2 têm as opções do fórum e batem com os prints");
// Regras do dono (27/12/2026): runas só com opções vistas; nível 0..10; [Addition] sem repetir opção
{ const r = B({ slots:{ arma:"spear" }, runas:{ arma:{ lines:[{ opt:"crit_dmg", grade:"medium", nivel:4, val:34 }, { opt:"move_spd", grade:"low", val:6 }, { opt:"str", grade:"low", nivel:99, val:5 }] } } }).runas.arma.lines;
  ok(r.length === 2 && r[0].nivel === 4 && r[1].nivel === 10 && !r.some(x => x.opt === "move_spd"), "runa: opção fora da lista sai; nível guardado e limitado a 10");
  const a = B({ slots:{ Hat:"ds_hat" }, adicao:{ Hat:{ lines:[{ opt:"con", val:20 }, { opt:"con", val:20 }] } } }).adicao.Hat.lines;
  ok(a.length === 1, "[Addition]: a mesma opção nas duas linhas não é aceita"); }
// _mesclar em conjunto: muda só campos simples
{ const pk = { formato:"calc9d-pacote", versao_formato:3, id:"t-mesclar", nome:"t", versao:"1", depende:["base"], sets:{ dragon_slayer:{ _mesclar:true, ativacao_pendente:true } } };
  const c2 = Catalogo.criarCatalogo([require(P + "data3.js"), pk]); const s = c2.set("dragon_slayer");
  ok(s.ativacao_pendente === true && s.linhas.length === cat.set("dragon_slayer").linhas.length && JSON.stringify(s.ativacao) === JSON.stringify(cat.set("dragon_slayer").ativacao), "_mesclar no conjunto: marca pendência sem perder linhas e ativação");
  const pk2 = { ...pk, id:"t-m2", sets:{ dragon_slayer:{ _mesclar:true, ativacao:{ "2":99 } } } }; const c3 = Catalogo.criarCatalogo([require(P + "data3.js"), pk2]);
  ok(JSON.stringify(c3.set("dragon_slayer").ativacao) === JSON.stringify(cat.set("dragon_slayer").ativacao) && c3.avisos.some(a => /fora do nº de linhas/.test(a.msg)), "_mesclar com ativação impossível é ignorado e avisa"); }
console.log(falhas ? `\n${falhas} FALHA(S) de ${n}` : `\nTODOS OS ${n} TESTES PASSARAM`);
process.exit(falhas ? 1 : 0);
