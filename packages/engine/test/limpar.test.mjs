// Vassourinha: Motor3.limparBuild devolve itens para a bag e zera só a parte pedida.
import { criarRequire, DIR_API } from "./shim.mjs";
const require = criarRequire(); const P = DIR_API + "/";
const M = require(P + "engine3.js");
let falhas = 0, n = 0; const ok = (c, msg) => { n++; console.log(c ? "  ✔" : "  ✖", msg); if (!c) falhas++; };
const cheio = () => M.sanearBuild({
  nome:"Teste", nivel:252, chi:{ Str:60, Ess:60, Wis:295, Con:345, Dex:390 },
  slots:{ arma:"spear", arma2:"sword", Hat:"ds_hat", Jacket:"ds_jacket", Pants:"ds_pants", Wristbands:"ds_wrist", Boots:"ds_boots", Deco:"xmas_deco", Bag1:"red_bag1", Belonging1:"x", R1:"dd_gold", R2:"dd_iron" },
  orn:{ arma:["orn_arma","orn_arma","",""], Hat:["orn_res","orn_res","orn_res","orn_res"], Deco:["xmas_bead",""] },
  refino:{ arma:18, Hat:15, Jacket:15 }, scroll:{ arma:2 }, epithet:"abyssal",
  elixir:{ Str:[2,3,4,5,6,6,6,6,7,10], Ess:Array(10).fill(0), Wis:Array(10).fill(0), Con:Array(10).fill(0), Dex:Array(10).fill(0) },
  comrade:{ Res:[1000, 2000, 3000, 4000] }, guardian:{ pet:"p1", skills:["a"] }, band:{ b1:3 },
  sealed:{ R1:{ max:6, lines:[] } },
}).build;
const L = g => M.limparBuild(cheio(), g);

let b = L("roupas");
ok(["Hat","Jacket","Pants","Wristbands","Boots"].every(s => !b.slots[s]) && b.slots.arma === "spear" && b.slots.R1 === "dd_gold", "roupas: tira as 5 peças e deixa arma e relics");
ok(!b.orn.Hat && !b.refino.Hat && !b.refino.Jacket && b.refino.arma === 18 && b.orn.arma, "roupas: leva junto ornamentos e refino das roupas, não os da arma");
b = L("armas");
ok(!b.slots.arma && !b.slots.arma2 && !b.orn.arma && !b.refino.arma && !b.scroll.arma && b.slots.Hat === "ds_hat", "armas: arma, arma 2, ornamentos, refino e scroll da arma");
b = L("relics");
ok(!b.slots.R1 && !b.slots.R2 && !(b.sealed || {}).R1 && b.slots.Deco === "xmas_deco", "relics: 16 slots e o selado delas");
b = L("deco"); ok(!b.slots.Deco && !b.orn.Deco, "deco: peça e ornamentos");
b = L("bags"); ok(!b.slots.Bag1 && b.slots.Belonging1 === "x", "bags: só as bags");
b = L("belongings"); ok(!b.slots.Belonging1 && b.slots.Bag1 === "red_bag1", "belongings: só os belongings");
b = L("itens"); ok(Object.keys(b.slots).length === 0 && Object.keys(b.orn).length === 0 && b.epithet === "abyssal" && b.chi.Wis === 295, "itens: tudo volta para a bag; epithet e Chi ficam");
b = L("orn"); ok(Object.keys(b.orn).length === 0 && b.slots.Hat === "ds_hat", "ornamentos: tira todos e mantém os itens");
b = L("ref"); ok(Object.keys(b.refino).length === 0 && Object.keys(b.scroll).length === 0 && b.slots.arma === "spear", "refinos: tudo +0, sem scroll");
b = L("chi"); ok(["Str","Ess","Wis","Con","Dex"].every(a => b.chi[a] === 8) && b.elixir.Str[9] === 10, "atributos: Chi volta a 8; elixir fica");
b = L("elixir"); ok(b.elixir.Str.every(v => v === 0) && b.elixirP.Str.every(p => !p) && b.chi.Wis === 295, "elixir: zera e tira premium; Chi fica");
b = L("yysb"); ok(b.comrade.Res.every(v => v === 0), "YYSB Comrade zerado");
b = L("epithet"); ok(b.epithet === "", "epithet");
b = L("pet"); ok(b.guardian.pet === "none" && !b.guardian.skills.length, "pet");
b = L("band"); ok(!Object.keys(b.band).length, "band");
b = L("tudo");
ok(b.nivel === 252 && b.nome === "Teste" && !Object.keys(b.slots).length && !b.epithet && b.chi.Wis === 8 && b.elixir.Str.every(v => !v) && b.comrade.Res.every(v => !v) && b.guardian.pet === "none" && !Object.keys(b.band).length && !Object.keys(b.refino).length, "tudo: personagem vazio, mantendo nível e nome");
ok(JSON.stringify(cheio().slots.Hat) === '"ds_hat"', "não altera a build original");
ok(!M.temParaLimpar(L("roupas"), "roupas") && M.temParaLimpar(cheio(), "roupas"), "temParaLimpar liga/desliga o botão");
let erro = false; try { M.limparBuild(cheio(), "xyz"); } catch { erro = true; } ok(erro, "grupo desconhecido dá erro");
ok(M.LIMPAR_GRUPOS.length === 16, "16 grupos");
console.log(falhas ? `\n${falhas} de ${n} testes falharam` : `\nTODOS OS ${n} TESTES PASSARAM`);
process.exit(falhas ? 1 : 0);
