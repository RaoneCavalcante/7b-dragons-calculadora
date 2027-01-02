// Calculadora 9Dragons v3 — Motor de cálculo (regras medidas nos prints do jogo) + refino/scroll.
// Trabalha sobre um catálogo criado por Catalogo.criarCatalogo(). Expõe o global `Motor3`.
import Catalogo from "./catalog.js";
const Motor3 = (() => {
  const CAT = typeof Catalogo !== "undefined" ? Catalogo : (typeof require === "function" ? require("./catalog.js") : null);
  const ATRIBUTOS = ["Str", "Ess", "Wis", "Con", "Dex"];
  const RES = ["Yin", "Yang", "Soul", "Body"];
  const LIMITES = { AtkSpd:100, PhysRefl:100, CKRefl:100, CC:100, MoveSpd:125, Cooldown:50, CastTime:50 };
  const PISO_ZERO = ["CastTime", "Cooldown"];     // não existe redução negativa
  // Elixir básico: máximo de cada nível (L1..L10), confirmados com "(max)" no jogo. Soma +55. Premium: 1..500 em qualquer nível.
  const ELIXIR_MAX = [2, 3, 4, 5, 6, 6, 6, 6, 7, 10], ELIXIR_MIN = -99, PREMIUM_MAX = 500;
  const NIVEL_MAX = 255, CHI_MIN = 8, CHI_MAX = 9999, COMRADE_MAX = 999999;
  const REFINAVEIS = ["arma", "Hat", "Jacket", "Pants", "Wristbands", "Boots"];
  // Scroll +1/+2: toda arma; roupa só se o item tiver aceita_scroll (ex.: set Soaring Dark Dragon).
  const aceitaScroll = (slot, it) => slot === "arma" || !!(it && it.aceita_scroll && REFINAVEIS.includes(slot));
  const ORN_QTD = { arma:4, Hat:4, Jacket:4, Pants:4, Wristbands:4, Boots:4, Deco:4 };
  const PCT_DIRETOS = ["Crit", "CritDmg", "CritDef", "WD", "AbsHP", "AbsVE", "AtkSpd", "CastTime", "Cooldown", "PhysRefl", "CKRefl", "CKReflDown", "CC", "MoveSpd", "PvpDef", "BlockC"];

  const EFEITOS = {
    Attr:"Todos os atributos", Str:"Strength", Ess:"Essence", Wis:"Wisdom", Con:"Constitution", Dex:"Dexterity",
    Life:"Max Life", Vital:"Max Vital", PCKDmg:"Physical/CK Damage", CKDmgFlat:"Chi Kung Damage", DmgFlat:"Damage (físico)",
    YYSB:"YYSB Damage", YinDmg:"Yin Damage", YangDmg:"Yang Damage", SoulDmg:"Soul Damage", BodyDmg:"Body Damage",
    Def:"Defense", PCKDef:"Physical/CK Defense", CKDef:"CK Defense", AR:"Attack Rate", CKAR:"CK Atk Rate", ARPct:"Attack Rate %", CKARPct:"CK Atk Rate %",
    Dodge:"Dodge", CKDodge:"CK Dodge", Crit:"Crit Rate %", CritDmg:"Dano no crítico %", CritDef:"Crit Defense %", WD:"Weapon Damage %", WDflat:"Weapon Damage (+)",
    AbsHP:"Absorve Life %", AbsVE:"Absorve Vital %", AtkSpd:"Atk Speed %", CastTime:"Cast Time %", Cooldown:"Cooldown %",
    PhysRefl:"Reflete dano físico %", CKRefl:"Reflete dano CK %", CKReflDown:"CK Refl Down %", CC:"CC Resistance %", MoveSpd:"Move Speed %",
    PvpDef:"PVP Def %", BlockC:"Block Rate (C)", Res:"All Resistance", ResPct:"All Resistance %", YinRes:"Yin Resistance", YangRes:"Yang Resistance", SoulRes:"Soul Resistance", BodyRes:"Body Resistance",
    Drop:"Item Drop %", Exp:"EXP %", Gold:"Gold Drop %", Refine:"Refinamento %", Create:"Criação %", KFExp:"EXP Kung Fu %",
    LifePct:"Max Life % (não calculado)", VitalPct:"Max Vital % (não calculado)", CKDmgPct:"CK Damage % (não calculado)", CKDmgPct2:"CK Damage % (não calculado)", LifeMed:"Max Life (medido, oculto)", VitalMed:"Max Vital (medido, oculto)", CKDmgMed:"CK Dmg (medido, oculto)",
    AttrPct:"Todos os atributos % (sobre Chi + elixir)", YinDmgPct:"Yin Damage %", YangDmgPct:"Yang Damage %", SoulDmgPct:"Soul Damage %", BodyDmgPct:"Body Damage %",
    CKCritDodge:"CK Crit Dodge %", CritDodge:"Crit Dodge % (físico)", PhysDmgPct:"Physical Damage % (não calculado)", CKBalance:"CK Balance %", PvpOffset:"PVP: ignora redução %", PvpDmgDown:"PVP: dano recebido −%", PvpCancel:"PVP: cancela redução %",
    MinArtPct:"Min Martial Art Dmg %", Crash:"Crash-Formation %", MinWD:"Min Weapon Damage", MaxWD:"Max Weapon Damage",
    AtkSuccess:"Attack Success", Evade:"Evade", PvpDuel:"PVP duelo −%", OffsetShield:"Offset-Shield %", DmgVsHeretic:"Dano vs Heretical %", DmgTakenDown:"Dano recebido −%", PveDmgPct:"Dano em PvE % (não entra na janela C)", YYSBRes:"YYSB Resistance (não calculado)", YYSBResPct:"YYSB Resistance % (não calculado)",
    // Chaves novas da Sealed Extension (só exibidas; nenhuma entra nos números da janela C):
    WillPct:"Max Will % (não calculado)", DefPct:"Defense % (não calculado)", CKCrit:"CK Crit Rate % (não calculado)", Balance:"Physical Balance % (não calculado)",
    DmgVsHuman:"Dano vs Human (Deviant Clan) %", DmgVsBeast:"Dano vs Beast (Deviant Clan) %", ExpDay:"EXP de dia %", ExpNight:"EXP de noite %", MinWDPct:"Min Weapon Damage %", MaxWDPct:"Max Weapon Damage %",
  };
  // ---------- Sealed Extension ("Unsealed Beads") ----------
  // Cada item tem até 6 slots selados (máximo fixo do item: catálogo `sealed_max`; desconhecido = o jogador informa).
  // Cada linha aberta = uma opção sorteada com um grau (Lowest..Highest) e um valor lido no tooltip.
  // Fonte da lista: guia "[Sealed Combination Relic]" (Redfox, 2016) + "Defense %" (fórum, 2018). pesquisa/beads/relatorio_beads.md.
  // Categoria: "c"  = aparece na janela C e o motor soma como uma linha de item (mesma chave de efeito);
  //            "cn" = aparece na janela C, mas a chave ainda não é calculada pelo motor (igual às linhas de item com a mesma chave);
  //            "cb" = só em combate. PROVA (tools/beads_prova.js): o personagem de referência tem 18×6 "[Highest] Yin Damage 7%"
  //                   e, em 5 etapas de prints, o CK Dmg da janela C bate EXATO só com as linhas fixas dos itens. Logo, dano
  //                   elemental % (Yin/Yang/Soul/Body) não muda nenhum número da janela C. Vai para r.combate.
  // [id, rótulo do jogo (EN), unidade ("%", "" = fixo, "‰"), chave de efeito, categoria, teto sensato, valor sugerido, fator]
  const SELADO_GRAUS = ["lowest", "low", "medium", "high", "highest"];   // vistos: Low, Medium, High, Highest; Lowest mantido por garantia
  // Só Relics e Belongings têm Sealed Extension (prints do jogo: pesquisa/beads/tipos_com_selado.md).
  // Armas e roupas (Hat, Jacket, Pants, Boots, Wristbands) só têm os 4 slots de ornamento; Deco e Bags também não têm.
  const SEM_SELADO = ["arma", "arma2", "Hat", "Jacket", "Pants", "Boots", "Wristbands", "Deco", "Bag1", "Bag2", "Bag3", "Bag4"];
  const temSelado = slot => /^R(?:[1-9]|1[0-6])$/.test(slot) || slot === "Belonging1" || slot === "Belonging2";
  // Valores confirmados no jogo por opção e grau (os outros o jogador digita do tooltip).
  const SELADO_CONHECIDO = { "yin_pct|highest":7, "yang_pct|highest":7, "soul_pct|highest":7, "body_pct|highest":7, "drop|highest":5 };
  const SELADO_MAX = 6;
  const SELADO_LISTA = [
    ["ar_pct", "Attack Rate", "%", "ARPct", "c", 100, 6], ["ck_rate", "Chi Kung Rate", "%", "CKARPct", "c", 100, 6],
    ["phys_crit", "Physical Critical Rate", "%", "Crit", "c", 100, 1], ["crit_dmg", "Damage in Critical Hit", "%", "CritDmg", "c", 100, 1],
    ["abs_life", "Absorb Life", "‰", "AbsHP", "c", 100, 1, 0.1], ["abs_vital", "Absorb Vital Energy", "‰", "AbsVE", "c", 100, 1, 0.1],
    ["move_spd", "Movement Speed", "%", "MoveSpd", "c", 100, 6],
    ["str", "Strength", "", "Str", "c", 500, 1], ["ess", "Essence", "", "Ess", "c", 500, 1], ["wis", "Wisdom", "", "Wis", "c", 500, 1],
    ["con", "Constitution", "", "Con", "c", 500, 1], ["dex", "Dexterity", "", "Dex", "c", 500, 1], ["all_attr", "All Attributes", "", "Attr", "c", 500, 1],
    ["res_all", "All Resistance", "", "Res", "c", 500, 1], ["res_yin", "Yin Resistance", "", "YinRes", "c", 500, 3], ["res_yang", "Yang Resistance", "", "YangRes", "c", 500, 3],
    ["res_soul", "Soul Resistance", "", "SoulRes", "c", 500, 3], ["res_body", "Body Resistance", "", "BodyRes", "c", 500, 3],
    ["drop", "Item Drop Rate", "%", "Drop", "c", 100, 1], ["gold", "Gold Drop Rate", "%", "Gold", "c", 100, 1],
    ["life_pct", "Maximum Life", "%", "LifePct", "cn", 100, 1], ["vital_pct", "Maximum Vital Energy", "%", "VitalPct", "cn", 100, 1], ["will_pct", "Maximum Will", "%", "WillPct", "cn", 100, 1],
    ["phys_pct", "Physical Damage", "%", "PhysDmgPct", "cn", 100, 1], ["ck_pct", "Chi Kung Damage", "%", "CKDmgPct", "cn", 100, 1], ["def_pct", "Defense", "%", "DefPct", "cn", 100, 1],
    ["ck_crit", "Chi Kung Critical Rate", "%", "CKCrit", "cn", 100, 1], ["phys_bal", "Physical Balance", "%", "Balance", "cn", 100, 1], ["ck_bal", "Chi Kung Balance", "%", "CKBalance", "cn", 100, 1],
    ["yin_pct", "Yin Damage", "%", "YinDmgPct", "cb", 100, 7], ["yang_pct", "Yang Damage", "%", "YangDmgPct", "cb", 100, 7],
    ["soul_pct", "Soul Damage", "%", "SoulDmgPct", "cb", 100, 7], ["body_pct", "Body Damage", "%", "BodyDmgPct", "cb", 100, 7],
    ["vs_human", "Damage: Human (Deviant Clan)", "%", "DmgVsHuman", "cb", 100, 1], ["vs_beast", "Damage: Beast (Deviant Clan)", "%", "DmgVsBeast", "cb", 100, 1],
    ["exp_day", "Day Time: EXP", "%", "ExpDay", "cb", 100, 1], ["exp_night", "Night Time: EXP", "%", "ExpNight", "cb", 100, 1],
    ["min_wd", "Minimum Weapon Damage", "%", "MinWDPct", "cb", 100, 1], ["max_wd", "Maximum Weapon Damage", "%", "MaxWDPct", "cb", 100, 1],
  ];
  const SELADO = Object.fromEntries(SELADO_LISTA.map(([id, en, unid, chave, cat, cap, pad, fator]) => [id, { id, en, unid, chave, cat, cap, pad, fator:fator || 1 }]));
  // Chaves que só valem em combate (r.combate). Inclui as mesmas chaves vindas de itens/conjuntos (ex.: set Demon-faced, Yin Damage %).
  const COMBATE_CHAVES = ["YinDmgPct", "YangDmgPct", "SoulDmgPct", "BodyDmgPct", "DmgVsHuman", "DmgVsBeast", "ExpDay", "ExpNight", "MinWDPct", "MaxWDPct"];
  // ---------- Option Switch Runes (arma) e [Addition] (roupas) ----------
  // Runas: até 6 linhas sorteadas na arma, com grau (Lowest..Highest); trocam com item de cash (Option Exchange).
  // [Addition]: 2 linhas sorteadas na roupa ao refinar (entre +10 e +13); também trocam com item de cash.
  // Usam a mesma lista de opções do Sealed, mais as que só apareceram nelas. Valores vistos nos prints do jogo; o resto o jogador digita.
  const OPC_EXTRA = [["crit_def", "Critical Defense", "%", "CritDef", "c", 500, 20], ["wd_flat", "Weapon Damage", "", "WDflat", "c", 5000, 160], ["yang_dmg", "Yang Damage", "", "YangDmg", "c", 100000, 70],
    ["life_flat", "Maximum Life", "", "Life", "c", 100000, 3000], ["yin_dmg", "Yin Damage", "", "YinDmg", "c", 100000, 70], ["soul_dmg", "Soul Damage", "", "SoulDmg", "c", 100000, 70], ["body_dmg", "Body Damage", "", "BodyDmg", "c", 100000, 70],
    ["dodge", "Dodge", "", "Dodge", "c", 100000, 100], ["ck_dodge", "Chi Kung Dodge", "", "CKDodge", "c", 100000, 100]];
  const OPCOES = { ...SELADO, ...Object.fromEntries(OPC_EXTRA.map(([id, en, unid, chave, cat, cap, pad, fator]) => [id, { id, en, unid, chave, cat, cap, pad, fator:fator || 1 }])) };
  const OPCOES_LISTA = [...SELADO_LISTA.map(x => x[0]), ...OPC_EXTRA.map(x => x[0])];
  const RUNA_MAX = 6, ADICAO_MAX = 2;
  const temRunas = slot => slot === "arma";
  const temAdicao = slot => ["Hat", "Jacket", "Pants", "Boots", "Wristbands"].includes(slot);
  // Vistos: Dark Soul Spear (+18) e Dark Soul Dagger.
  const RUNA_CONHECIDO = { "crit_dmg|medium":30, "crit_dmg|high":35, "min_wd|low":25, "yin_pct|lowest":20, "phys_pct|low":25, "abs_life|medium":20, "life_flat|low":3000, "crit_dmg|highest":40, "dex|low":27, "drop|highest":16, "crit_def|medium":20, "max_wd|low":25, "min_wd|lowest":20, "phys_pct|lowest":20, "phys_pct|high":35,
    "str|lowest":22, "con|low":27, "wis|lowest":22, "abs_life|low":15, "soul_pct|lowest":20 };
  // Vistos no Dragon Slayer +15 (Hat, Jacket, Pants, Boots, Wristbands): opção → valor.
  const ADICAO_VISTO = { all_attr:10, str:20, life_pct:10, vital_pct:10, res_yin:70, abs_vital:10, res_body:70, ar_pct:10, ck_rate:10, con:20, yang_dmg:70, abs_life:10, wd_flat:160 };
  // Opções possíveis de cada linha do [Addition] (fórum Redfox, "Clothes 13-th stat", relato de 21/06/2020; sem valores).
  //  Linha 1: ataque/defesa/atributos/absorção/drop/crítico. Linha 2: dano e resistência elementais + Weapon Damage (fixo).
  //  "Attack (Physical/Chi Kung)" e "Max Weapon Attack" ficaram nas opções em % do motor até um print mostrar a unidade.
  const ADICAO_OPCOES = [
    ["ar_pct", "ck_rate", "dodge", "ck_dodge", "phys_pct", "ck_pct", "life_pct", "vital_pct", "str", "ess", "wis", "con", "dex", "abs_life", "abs_vital", "move_spd", "all_attr", "drop", "crit_dmg", "phys_crit", "max_wd", "gold"],
    ["yin_dmg", "yang_dmg", "soul_dmg", "body_dmg", "res_yin", "res_yang", "res_soul", "res_body", "wd_flat"],
  ];
  // Runas: só as opções que já apareceram nos prints (o dono pediu a lista filtrada). Nível 0..10.
  const RUNA_OPCOES = [...new Set(Object.keys(RUNA_CONHECIDO).map(k => k.split("|")[0]))];
  const RUNA_NIVEL_MAX = 10;
  const LINHAS_CAMPO = { runas:{ max:RUNA_MAX, ok:temRunas, grau:true }, adicao:{ max:ADICAO_MAX, ok:temAdicao, grau:false } };
  // Efeito das linhas de um slot (‰ × 0,1 = %).
  function efLinhas(lines, max) { const ef = {}; (Array.isArray(lines) ? lines : []).slice(0, max).forEach(l => { const o = l && OPCOES[l.opt]; const v = o ? num(l.val) * o.fator : 0; if (v) ef[o.chave] = (ef[o.chave] || 0) + v; }); return ef; }
  // Máximo de slots selados de um slot da build: o do item (catálogo) vence; senão o que o jogador informou; senão desconhecido (null).
  const seladoMax = (build, cat, slot) => { if (!temSelado(slot)) return 0; const it = cat && cat.item(build?.slots?.[slot]); const m = it && Number.isInteger(it.sealed_max) ? it.sealed_max : build?.sealed?.[slot]?.max; return Number.isInteger(m) ? m : null; };
  // Quanto cada ponto de atributo gera. Medido em dois pontos:
  //  nível 0–2: THEOO e AzsellL (Life 20×Con, Vital 16,5×Ess, Def 5×Con+1×Str, CK Def 5×Ess+1×Wis, CK Dmg 3×Wis, Atk Rate 15×Dex, Dodge 10×Dex)
  //  nível 252: personagem de referência (itens de +X em todos os atributos).
  // Entre os dois, estimativa linear pelo nível.
  const CONV_N0 = { DmgBase:0, LifeCon:20, VitalEss:16.5, CKWis:3, DmgStr:3, DefCon:5, DefStr:1, CKDefEss:5, CKDefWis:1, ARDex:15, CKARDex:15, DodgeDex:10, CKDodgeDex:10 };
  const CONV = { DmgBase:213, LifeCon:25, VitalEss:35, CKWis:7.25, DmgStr:3.54, DefCon:20 / 3, DefStr:4 / 3, CKDefEss:10, CKDefWis:2, ARDex:15, CKARDex:20, DodgeDex:12, CKDodgeDex:16 };
  // Atk Rate/Dex e CK Atk Rate/Dex no 252 (v14b): 15 e 20, medidos nos prints em que o % NÃO estava ativo
  //  (+pants: AR +4.950 = 16,5×300 já COM a Jacket 10% → 15×1,1; CK AR +6.000 = 20×300 SEM a Wristbands).
  //  Os 16,5/22 antigos eram 15/20 × 1,1: já traziam o Attack Rate % do personagem de referência.
  const NIVEL_REF = 252;
  // Tabela de refino da arma (f × dano máx + k), a mesma da janela de refino.
  const REF_ARMA_DANO = [[0,0],[0.10,10],[0.20,20],[0.31,40],[0.42,60],[0.63,85],[0.74,115],[0.85,155],[1.11,205],[1.28,265],[1.45,335],[1.77,427],[2.09,512],[2.36,607],[2.69,712],[3.07,822],[3.60,965],[4.20,1110],[4.80,1280],[5.60,1455],[6.60,1645]];
  // Nível ausente (builds de calibração/antigas sem o campo) = tabela do 252. Texto inválido ou negativo = 0. Do 252 ao 255 (máximo do jogo) usa a tabela do 252, último nível medido.
  // Pontos de Chi totais (tela do clã) por nível: 8 fixos × 5 + 10 da criação + 4 por nível, 6 no 1º nível de cada título
  // (a cada 12 níveis: 13, 25, …). Confere com o personagem de referência: nível 252 = 1.098. Máximo do jogo (255) = 1.112.
  function chiTotalNivel(nivel) {
    const n = Math.max(0, Math.min(NIVEL_MAX, Math.round(+nivel) || 0));
    return 50 + 4 * n + (n >= 1 ? 2 * Math.floor((n - 1) / 12) : 0);
  }
  function convPara(nivel) {
    if (nivel === undefined || nivel === null || nivel === "" || +nivel >= NIVEL_REF) return CONV;
    const n = +nivel; const t = (Number.isFinite(n) && n > 0 ? n : 0) / NIVEL_REF, c = { ...CONV };
    for (const k in CONV_N0) c[k] = CONV_N0[k] + (CONV[k] - CONV_N0[k]) * t;
    return c;
  }

  const somar = (S, ef, mult = 1) => { for (const k in ef) S[k] = (S[k] || 0) + ef[k] * mult; };
  // Roupa: linhas laranja do tipo de refino escolhido (Chi Kung ou Physical) valem "por nível × refino".
  const MAPA_TIPO = { CKDef:"Def", CKAR:"AR", CKDodge:"Dodge", CKDmgPct2:"PhysDmgPct", CKCritDodge:"CritDodge", Wis:"Str" };
  const trocarTipo = (pn, de, para) => { if (de === para) return { ...pn }; const inv = Object.fromEntries(Object.entries(MAPA_TIPO).map(([a, b]) => [b, a])); const m = de === "ck" ? MAPA_TIPO : inv; const o = {}; for (const k in pn) o[m[k] || k] = (o[m[k] || k] || 0) + pn[k]; return o; };
  const vezes = (ef, n) => Object.fromEntries(Object.entries(ef).map(([k, v]) => [k, v * n]));
  const sub = (a, b) => { const o = { ...a }; for (const k in b) o[k] = (o[k] || 0) - b[k]; for (const k in o) if (!o[k]) delete o[k]; return o; };

  function linhasAtivas(set, n) {
    if (!n) return 0;
    if (set.ativacao[n] !== undefined) return set.ativacao[n];
    const ks = Object.keys(set.ativacao).map(Number).filter(k => k <= n).sort((a, b) => b - a);
    return ks.length ? set.ativacao[ks[0]] : 0;
  }
  const efOrn = (o, slot) => (slot === "arma" ? o.ef_arma : o.ef_roupa) || o.ef || {};

  // ---------- Refino ----------
  // Tabela: { modo:"acumulado"|"incremental", niveis:{ "nível": {efeitos} } }.
  // acumulado: niveis[N] = efeito total de +0 até +N. incremental: niveis[N] = o que o nível N acrescenta.
  function valorTabela(t, nivel) {
    if (!nivel) return {};
    const nv = t.niveis || {};
    if ((t.modo || "acumulado") === "acumulado") return nv[nivel] ? { ...nv[nivel] } : null;
    const S = {}; for (let i = 1; i <= nivel; i++) { if (!nv[i]) return null; somar(S, nv[i]); } return S;
  }
  function tabelaRefino(cat, it) {
    if (it.refino_tabela) return { t:it.refino_tabela, origem:"item" };
    const grupo = it.tipo === "arma" ? "arma" : "roupa";
    for (const k of [it.tipo === "arma" && it.subtipo ? "arma." + it.subtipo : null, it.tipo !== "arma" ? it.tipo : null, grupo]) if (k && cat.refino[k]) return { t:cat.refino[k], origem:k };
    return null;
  }
  function tabelaScroll(cat, it) {
    if (it.scroll_tabela) return { t:it.scroll_tabela, origem:"item" };
    for (const k of [it.subtipo ? "scroll." + it.subtipo : null, "scroll"]) if (k && cat.refino[k]) return { t:cat.refino[k], origem:k };
    return null;
  }
  // Diferença de efeito entre o nível escolhido e o nível de referência do item (os efeitos do item já incluem a referência).
  function deltaNivel(tab, nivel, ref, rot, avisos) {
    if (nivel === ref) return {};
    if (ref === null || ref === undefined) { avisos.push(`${rot}: nível de referência desconhecido; mudança de refino ignorada.`); return {}; }
    if (!tab) { avisos.push(`${rot}: sem tabela de refino; efeito de +${ref} → +${nivel} ainda não calculado.`); return {}; }
    const a = valorTabela(tab.t, nivel), b = valorTabela(tab.t, ref);
    if (!a || !b) { avisos.push(`${rot}: tabela "${tab.origem}" não tem os níveis +${ref} e +${nivel}; ignorado.`); return {}; }
    return sub(a, b);
  }
  // Situação de refino de cada slot refinável (para a interface).
  function estadoRefino(build, cat) {
    const out = [];
    for (const slot of REFINAVEIS) {
      const it = cat.item(build.slots?.[slot]); if (!it) continue;
      const ref = it.refino_ref ?? null, nivel = clampRef(build.refino?.[slot] ?? ref, refMax(slot));
      const e = { slot, item:it.id, ref, nivel, temTabela:!!tabelaRefino(cat, it), delta:{}, avisos:[] };
      e.delta = deltaNivel(tabelaRefino(cat, it), nivel, ref, it.nome, e.avisos);
      if (slot !== "arma" && it.refino_linhas && ref !== null) {
        const rl = it.refino_linhas, tipo = build.refTipo?.[slot] || rl.tipo;
        // Roupa com scroll: as linhas [Chi Kung] contam refino + scroll (ex.: +15 +2 = 17 níveis).
        const scR = aceitaScroll(slot, it) ? it.scroll_ref ?? 0 : 0, sc = aceitaScroll(slot, it) ? clampScroll(build.scroll?.[slot] ?? scR) : 0;
        e.delta = sub(vezes(trocarTipo(rl.por_nivel, rl.tipo, tipo), nivel + sc), vezes(rl.por_nivel, ref + scR));
        e.temTabela = true; e.tipo = tipo; e.tipoRef = rl.tipo; e.estimado = tipo !== rl.tipo; e.avisos = [];
      }
      if (slot === "arma") {
        e.scrollRef = it.scroll_ref ?? 0; e.scroll = clampScroll(build.scroll?.arma ?? e.scrollRef);
        e.temTabelaScroll = !!tabelaScroll(cat, it);
        somar(e.delta, deltaNivel(tabelaScroll(cat, it), e.scroll, e.scrollRef, it.nome + " (scroll)", e.avisos));
        e.total = (nivel ?? 0) + e.scroll;
      } else if (aceitaScroll(slot, it)) {
        e.scrollRef = it.scroll_ref ?? 0; e.scroll = clampScroll(build.scroll?.[slot] ?? e.scrollRef); e.temTabelaScroll = !!it.refino_linhas;
        e.total = (nivel ?? 0) + e.scroll;
      } else e.total = nivel ?? 0;
      out.push(e);
    }
    return out;
  }
  // Limites do jogo: arma +0..+18 (+ Scroll +1 → +19 ou Scroll +2 → +20); roupas +0..+15.
  const REF_MAX_ARMA = 18, REF_MAX_ROUPA = 15, SCROLL_MAX = 2;
  const refMax = slot => slot === "arma" ? REF_MAX_ARMA : REF_MAX_ROUPA;
  const clampRef = (n, mx = REF_MAX_ARMA) => n === null || n === undefined ? n : Math.max(0, Math.min(mx, Math.round(+n || 0)));
  const clampScroll = n => Math.max(0, Math.min(SCROLL_MAX, Math.round(+n || 0)));
  const num = x => { const n = typeof x === "string" ? lerNumero(x) : +x; return Number.isFinite(n) ? n : 0; };

  // ---------- Coleta ----------
  function coletar(build, cat) {
    const S = {}, fontes = [], avisos = [], contagem = {}, pecasSet = {};
    const add = (origem, ef, mult = 1, slot, rot) => { if (!ef || !Object.keys(ef).length) return; somar(S, ef, mult); fontes.push({ origem, slot, ...(rot ? { rot } : {}), ef:mult === 1 ? ef : Object.fromEntries(Object.entries(ef).map(([k, v]) => [k, v * mult])) }); };
    const slots = build.slots || {}, slotOk = {};
    for (const slot in slots) {
      const it = cat.item(slots[slot]);
      if (!slots[slot]) continue;
      if (!it) { avisos.push(`Slot ${slot}: item "${slots[slot]}" não existe no catálogo.`); continue; }
      if (slot === "arma2") continue;                                    // secundária: atributos não contam
      if (CAT && CAT.SLOT[slot] && !CAT.slotAceita(slot, it)) { avisos.push(`Slot ${slot}: "${it.nome}" (${it.tipo}${it.par ? " par " + it.par : ""}) não cabe aqui; ignorado.`); continue; }
      slotOk[slot] = true;
      add(it.nome, it.ef, 1, slot);
      // Conjunto: conta peças DISTINTAS (o mesmo item em dois slots conta uma vez).
      if (it.set) { pecasSet[it.set] ||= new Set(); if (pecasSet[it.set].has(it.id)) avisos.push(`"${it.nome}" está equipado mais de uma vez; para o conjunto conta como 1 peça.`); pecasSet[it.set].add(it.id); contagem[it.set] = pecasSet[it.set].size; }
    }
    const refino = estadoRefino(build, cat);
    // [High End]: linha da roupa que só existe com refino +15.
    for (const e of refino) { if (e.slot === "arma") continue; const it = cat.item(slots[e.slot]); if (it && it.high_end && (e.nivel ?? 0) >= 15) add(`[High End] ${it.nome}`, it.high_end, 1, e.slot, { k:"high_end", nome:it.nome, slot:e.slot }); }
    for (const e of refino) { avisos.push(...e.avisos); add(`Refino ${e.slot} (+${e.ref ?? "?"} → +${e.nivel ?? "?"}${e.scroll !== undefined ? `, scroll +${e.scroll}` : ""})`, e.delta, 1, e.slot, { k:"ref", slot:e.slot, ref:e.ref, nivel:e.nivel, scroll:e.scroll ?? null }); }
    const setsAtivos = [];
    for (const sid in contagem) {
      const set = cat.set(sid); if (!set) continue;
      const n = contagem[sid], ativas = Math.min(linhasAtivas(set, n), set.linhas.length);
      const efSet = {}; for (let i = 0; i < ativas; i++) somar(efSet, set.linhas[i]);
      if (set.ciano) for (const k in set.ciano) { const v = set.ciano[k][n]; if (v) efSet[k] = (efSet[k] || 0) + v; }
      add(`Conjunto ${set.nome} (${n} peças, ${ativas}/${set.linhas.length} linhas)`, efSet, 1, undefined, { k:"set", nome:set.nome, n, a:ativas, t:set.linhas.length });
      setsAtivos.push({ id:sid, nome:set.nome, pecas:n, ativas, total:set.linhas.length, categoria:set.categoria || null });
    }
    for (const slot in (build.orn || {})) {
      if (!slots[slot] || slot === "arma2") continue;
      (build.orn[slot] || []).slice(0, ORN_QTD[slot] || 4).forEach((oid, i) => { const o = oid && cat.ornamento(oid); if (o) add(`Ornamento ${o.nome} (${slot} #${i + 1})`, efOrn(o, slot), 1, slot, { k:"orn", nome:o.nome, slot, i:i + 1 }); });
    }
    // Sealed Extension: soma como linha de item, na chave da opção (‰ ÷ 10 = %). Secundária (arma2) não conta.
    const selado = {};
    for (const slot in (build.sealed || {})) {
      if (!slotOk[slot] || slot === "arma2") continue;
      const it = cat.item(slots[slot]), sd = build.sealed[slot]; if (!sd || !Array.isArray(sd.lines)) continue;
      const mx = seladoMax(build, cat, slot), ef = {};
      sd.lines.slice(0, mx === null ? SELADO_MAX : mx).forEach(l => { const o = l && SELADO[l.opt]; const v = o ? num(l.val) * o.fator : 0; if (v) { ef[o.chave] = (ef[o.chave] || 0) + v; selado[o.chave] = (selado[o.chave] || 0) + v; } });
      add(`Sealed Extension ${it.nome}`, ef, 1, slot, { k:"sealed", nome:it.nome, slot });
    }
    // Option Switch Runes (arma) e [Addition] (roupas): somam como linha de item, só no slot certo.
    for (const campo in LINHAS_CAMPO) {
      const C = LINHAS_CAMPO[campo];
      for (const slot in (build[campo] || {})) {
        if (!slotOk[slot] || !C.ok(slot)) continue;
        const it = cat.item(slots[slot]), ef = efLinhas(build[campo][slot]?.lines, C.max);
        add(`${campo === "runas" ? "Option Switch Runes" : "[Addition]"} ${it.nome}`, ef, 1, slot, { k:campo, nome:it.nome, slot });
      }
    }
    const ep = cat.epithet(build.epithet); if (ep && ep.ef) add(`Epithet ${ep.nome}`, ep.ef);
    for (const bid in (build.band || {})) { const b = cat.band.find(x => x.id === bid), q = Math.max(0, Math.min(5, Math.round(num(build.band[bid])))); if (b && q) add(`Band ${b.nome} ×${q}`, b.ef, q); }
    const g = build.guardian || {}, pet = cat.pet(g.pet);
    if (pet && pet.id !== "none") {
      for (const sid of (g.skills || []).slice(0, 2)) {
        if (sid === "propria" && pet.propria) add(`Pet ${pet.propria.nome}`, pet.propria.ef);
        else if (!pet.semComuns && pet.rank >= 4) { const c = cat.pet_comuns.find(x => x.id === sid); if (c) add(`Pet ${c.nome}`, c.ef); }
      }
    }
    const elix = {};
    for (const a of ATRIBUTOS) elix[a] = (build.elixir?.[a] || []).reduce((x, y) => x + (+y || 0), 0);
    return { S, setsAtivos, elix, fontes, avisos, refino, slotOk, selado };
  }

  function calcular(build, cat, base) {
    const CONV = convPara(build.nivel);
    const c = coletar(build, cat), S = c.S, g = k => S[k] || 0;
    const verde = {}, tot = {};
    // Pontos de Chi distribuídos (tela do clã) + % de "todos os atributos" (ex.: Azure Bag +50%), que vale sobre Chi + elixir.
    const chi = build.chi || {};
    for (const a of ATRIBUTOS) { const ch = +chi[a] || 0; verde[a] = ch + Math.floor(g("AttrPct") / 100 * (ch + c.elix[a])) + g("Attr") + g(a) + base.attr[a]; tot[a] = verde[a] + c.elix[a]; }
    const r = {};
    r.Life = base.Life + CONV.LifeCon * tot.Con + g("Life") + g("LifeMed");
    r.Vital = base.Vital + CONV.VitalEss * tot.Ess + g("Vital") + g("VitalMed");
    r.CKDmg = base.CKDmg + CONV.CKWis * tot.Wis + g("PCKDmg") + g("CKDmgFlat") + g("YinDmg") + g("YangDmg") + g("SoulDmg") + g("BodyDmg") + 4 * g("YYSB") + g("CKDmgMed");
    r.Def = base.Def + CONV.DefCon * tot.Con + CONV.DefStr * tot.Str + g("Def") + g("PCKDef");
    r.CKDef = base.CKDef + CONV.CKDefEss * tot.Ess + CONV.CKDefWis * tot.Wis + g("CKDef") + g("PCKDef");
    // Attack Rate % / CK Atk Rate % (v14b): vale sobre o AR PRÓPRIO do personagem — base + pontos de Dex de TODAS as origens
    //  (Chi, elixir, AttrPct, "todos os atributos"/Dex de itens, relics, belongings) —, mas NÃO sobre as linhas fixas de
    //  Attack Rate/CK Atk Rate dos itens (ex.: Hat CK AR +750, Boots +2.800, lança −28). Mesma regra para toda build,
    //  com ou sem nível. Confere com os 15 prints (CK AR do +wrist: (525+20×3.521)×1,1+3.550 = 81.589,5 × 81.589).
    const arPts = base.AR + CONV.ARDex * tot.Dex, ckarPts = base.CKAR + CONV.CKARDex * tot.Dex;
    r.AR = arPts * (1 + g("ARPct") / 100) + g("AR");
    r.CKAR = ckarPts * (1 + g("CKARPct") / 100) + g("CKAR");
    r.Dodge = base.Dodge + CONV.DodgeDex * tot.Dex + g("Dodge");
    r.CKDodge = base.CKDodge + CONV.CKDodgeDex * tot.Dex + g("CKDodge");
    r.Excesso = {};
    for (const k of PCT_DIRETOS) { let v = (base[k] || 0) + g(k); if (LIMITES[k] !== undefined) { if (v > LIMITES[k] + 1e-9) r.Excesso[k] = v - LIMITES[k]; v = Math.min(v, LIMITES[k]); } if (PISO_ZERO.includes(k)) v = Math.max(0, v); r[k] = v; }
    r.WDflat = g("WDflat");
    // PVP Def (C) da tela C = "Offset Total Damage Reduce Amount (PvP)" dos itens (print 29/12: Wristbands 4000/10000 → 40%).
    r.PvpDefC = g("PvpOffset");
    // Damage físico (estimativa). Sem arma: base + Str + Physical/CK Dmg + 4×YYSB + Yin/Yang/Soul/Body Dmg.
    //  Nível 0: 3×Str (THEOO/AzsellL). Nível 252: 213 + 3,54×Str, medido nos prints do personagem de referência só com bags e com roupas+deco.
    // Com arma: soma dano da arma × (1 + Weapon Dmg % + fator do refino) + 4.800 — bate com a lança (+20) a menos de 1%;
    //  na build completa fica ~2% abaixo do jogo.
    //  "Damage (físico)" (DmgFlat) dos itens soma direto.
    const semArma = (base.Dmg || 0) + CONV.DmgBase + CONV.DmgStr * tot.Str + g("PCKDmg") + g("DmgFlat") + 4 * g("YYSB") + g("YinDmg") + g("YangDmg") + g("SoulDmg") + g("BodyDmg");
    const arma = c.slotOk.arma ? cat.item(build.slots?.arma) : null;
    r.Dmg = semArma; r.DmgMax = semArma; r.DmgArmaSemDados = false; r.DmgArmaCK = false;
    if (arma) {
      if (arma.dano_tipo === "ck") r.DmgArmaCK = true;               // Bracer: o dano da arma é CK, não entra no Damage físico
      else if (arma.dano_max) {
        // Mesmo nível que o painel de refino mostra (refino + scroll, com o scroll de referência quando não há escolha salva).
        const er = c.refino.find(e => e.slot === "arma");
        const nv = Math.max(0, Math.min(20, Math.round(er ? er.total : 0) || 0));
        const F = 1 + r.WD / 100 + REF_ARMA_DANO[nv][0], C = (CONV.DmgBase ? 4800 * (CONV.DmgBase / 213) : 0);
        r.Dmg = semArma + (arma.dano_min || arma.dano_max) * F + C; r.DmgMax = semArma + arma.dano_max * F + C;
      } else r.DmgArmaSemDados = true;
    }
    const pct = 1 + g("ResPct") / 100;
    RES.forEach((nm, i) => { r[nm] = (Math.max(0, num(build.comrade?.Res?.[i])) + g("Res") + g(nm + "Res")) * pct; });
    r.ResPct = g("ResPct");
    r.util = { Drop:g("Drop"), Exp:g("Exp"), Gold:g("Gold"), Refine:g("Refine"), Create:g("Create"), KFExp:g("KFExp"), YYSB:g("YYSB"), YinDmgPct:g("YinDmgPct") };
    // Bônus só de combate (não mudam a janela C): dano elemental %, dano vs Human/Beast, EXP dia/noite, Min/Max Weapon Damage %.
    r.combate = {}; for (const k of COMBATE_CHAVES) if (g(k)) r.combate[k] = g(k);
    // Opções seladas que aparecem na janela C mas que o motor ainda não calcula (Life %, Vital %, CK Damage %…): só as das beads.
    r.seladoNaoCalc = {}; for (const k in c.selado) if (SELADO_LISTA.some(o => o[3] === k && o[4] === "cn") && c.selado[k]) r.seladoNaoCalc[k] = c.selado[k];
    return { r, verde, elix:c.elix, tot, setsAtivos:c.setsAtivos, S, fontes:c.fontes, avisos:c.avisos };
  }

  // Base = tela de referência − contribuição dos itens da build de referência.
  function calibrar(buildRef, tela, cat) {
    const zero = { attr:{ Str:0, Ess:0, Wis:0, Con:0, Dex:0 }, Life:0, Vital:0, CKDmg:0, Def:0, CKDef:0, AR:0, CKAR:0, Dodge:0, CKDodge:0 };
    const semBase0 = calcular(buildRef, cat, zero);
    for (const a of ATRIBUTOS) zero.attr[a] = tela[a] - semBase0.verde[a];
    const rb = calcular(buildRef, cat, zero), semBase = rb.r;
    const base = JSON.parse(JSON.stringify(zero));
    for (const k of ["Life", "Vital", "CKDmg", "Def", "CKDef", "Dodge", "CKDodge", "AR", "CKAR"]) base[k] = tela[k] - semBase[k];
    // A base do AR/CK AR também recebe o Attack Rate % (é parte do AR próprio): divide pelo fator.
    base.AR /= 1 + (rb.S.ARPct || 0) / 100; base.CKAR /= 1 + (rb.S.CKARPct || 0) / 100;
    for (const k of ["Crit", "CritDmg", "CritDef", "WD", "AbsHP", "AbsVE", "PvpDef", "BlockC", "CKReflDown"]) base[k] = tela[k] - (semBase[k] || 0);
    return base;
  }
  // Usa a build/tela de referência que o pacote trouxe (cat.calibracao).
  function calibrarCatalogo(cat) {
    if (!cat.calibracao) throw new Error("Nenhum pacote carregado tem 'calibracao' (build + tela de referência).");
    return calibrar(cat.calibracao.build, cat.calibracao.tela, cat);
  }

  // ---------- Utilidades para a interface ----------
  // Corrige a build: refino 0..18 (arma) / 0..15 (roupas), scroll 0/1/2, slots incompatíveis, ornamentos a mais. Retorna { build, avisos }.
  function normalizarBuild(build, cat) {
    const b = JSON.parse(JSON.stringify(build || {})), avisos = [];
    b.v = 3; b.slots ||= {}; b.orn ||= {}; b.refino ||= {}; b.scroll ||= {};
    for (const s in b.slots) {
      const it = cat.item(b.slots[s]);
      if (b.slots[s] && !it) { avisos.push(`Slot ${s}: item "${b.slots[s]}" não existe; removido.`); delete b.slots[s]; }
      else if (it && CAT && CAT.SLOT[s] && !CAT.slotAceita(s, it)) { avisos.push(`Slot ${s}: "${it.nome}" não cabe; removido.`); delete b.slots[s]; }
    }
    for (const s in b.refino) { if (!REFINAVEIS.includes(s)) { delete b.refino[s]; continue; } const n = clampRef(b.refino[s], refMax(s)); if (n !== b.refino[s]) avisos.push(`Refino de ${s} ajustado para +${n}.`); b.refino[s] = n; }
    for (const s in b.scroll) { if (!aceitaScroll(s, cat.item(b.slots[s]))) { delete b.scroll[s]; continue; } b.scroll[s] = clampScroll(b.scroll[s]); }
    for (const s in b.orn) { const q = ORN_QTD[s] || 0; if (b.orn[s].length > q) { b.orn[s] = b.orn[s].slice(0, q); avisos.push(`Ornamentos de ${s} limitados a ${q}.`); } }
    if (b.guardian?.skills?.length > 2) { b.guardian.skills = b.guardian.skills.slice(0, 2); avisos.push("Pet: só 2 skills ativas."); }
    sanearSelado(b, cat, avisos); sanearLinhas(b, cat, avisos);
    return { build:b, avisos };
  }
  // Define item num slot. Ao trocar de item, zera ornamentos e refino escolhidos daquele slot (volta ao nível de referência do novo item).
  function equipar(build, cat, slot, itemId) {
    const b = JSON.parse(JSON.stringify(build));
    b.slots ||= {}; b.orn ||= {}; b.refino ||= {}; b.scroll ||= {};
    const semLinhas = () => { for (const c in LINHAS_CAMPO) { if (b[c]) { delete b[c][slot]; if (!Object.keys(b[c]).length) delete b[c]; } } };
    if (!itemId) { delete b.slots[slot]; delete b.orn[slot]; delete b.refino[slot]; if (b.sealed) delete b.sealed[slot]; semLinhas(); delete b.scroll[slot]; return { ok:true, build:b }; }
    const it = cat.item(itemId);
    if (!it) return { ok:false, msg:`Item "${itemId}" não existe.`, build };
    if (CAT && !CAT.slotAceita(slot, it)) return { ok:false, msg:`"${it.nome}" não cabe no slot ${slot}.`, build };
    if (b.slots[slot] !== itemId) { delete b.orn[slot]; delete b.refino[slot]; if (b.refTipo) delete b.refTipo[slot]; if (b.sealed) delete b.sealed[slot]; semLinhas(); delete b.scroll[slot]; }
    b.slots[slot] = itemId;
    return { ok:true, build:b };
  }
  // ---------- Escolha de slot (duplo clique / Equipar / arrastar) ----------
  // Slots principais (sem a Arma 2) que aceitam o item, na ordem da grade: Belonging1–2, R1–R16, Bag1–2 / Bag3–4…
  function slotsDoItem(cat, itOuId) {
    const it = typeof itOuId === "string" ? cat.item(itOuId) : itOuId; if (!it || !CAT) return [];
    return CAT.SLOTS.filter(s => !s.secundaria && CAT.slotAceita(s.id, it)).map(s => s.id);
  }
  // Onde equipar `itemId` sem arrastar. `alvo` = slot que o usuário escolheu (clicou) antes, ou null.
  // Categoria de 1 slot (arma, roupas, Deco): comportamento antigo (troca o que estiver lá).
  // Várias vagas: alvo escolhido → ali; senão 1º slot VAZIO; item já equipado → recusa (não duplica);
  // tudo cheio sem alvo → recusa (nunca sobrescreve o 1º slot calado).
  // Retorna { ok, slot } ou { ok:false, motivo:"dup"|"cheio"|"naoCabe", slot? } (dup: slot onde já está).
  function escolherSlot(build, cat, itemId, alvo) {
    const ok = slotsDoItem(cat, itemId); const sl = (build && build.slots) || {};
    if (!ok.length) return { ok:false, motivo:"naoCabe" };
    const temAlvo = !!alvo && ok.includes(alvo);
    if (ok.length === 1) return { ok:true, slot:ok[0] };
    const ja = ok.find(s => sl[s] === itemId);
    if (ja) return temAlvo && alvo === ja ? { ok:true, slot:ja } : { ok:false, motivo:"dup", slot:ja };
    if (temAlvo) return { ok:true, slot:alvo };
    const vazio = ok.find(s => !sl[s]);
    return vazio ? { ok:true, slot:vazio } : { ok:false, motivo:"cheio" };
  }
  // Próximo slot vazio da mesma categoria depois de `slot` (dá a volta), ou null. Faz o duplo clique seguir R1, R2, R3…
  function proximoVazio(build, slot) {
    const def = CAT && CAT.SLOT[slot]; if (!def) return null; const sl = (build && build.slots) || {};
    const grupo = CAT.SLOTS.filter(s => !s.secundaria && s.tipo === def.tipo && (s.par || "") === (def.par || "")).map(s => s.id);
    const i = grupo.indexOf(slot); const ordem = [...grupo.slice(i + 1), ...grupo.slice(0, i)];
    return ordem.find(s => !sl[s]) || null;
  }
  // Arrastar um item equipado para outro slot compatível: move; se o destino estiver ocupado, troca os dois.
  // Ornamentos/refino/Unsealed Beads vão junto com o item.
  function moverSlot(build, cat, de, para) {
    const b = JSON.parse(JSON.stringify(build)); b.slots ||= {};
    const id = b.slots[de]; if (!id || de === para) return { ok:!!id, build:b };
    const outro = b.slots[para];
    if (!CAT.slotAceita(para, cat.item(id)) || (outro && !CAT.slotAceita(de, cat.item(outro)))) return { ok:false, msg:"naoCabe", build };
    for (const k of ["slots", "orn", "refino", "refTipo", "sealed", "runas", "adicao"]) { if (!b[k]) continue; const a = b[k][de], c = b[k][para]; delete b[k][de]; delete b[k][para]; if (a !== undefined) b[k][para] = a; if (c !== undefined) b[k][de] = c; }
    return { ok:true, build:b, troca:!!outro };
  }
  function definirRefino(build, slot, nivel, scroll) {
    const b = JSON.parse(JSON.stringify(build)); b.refino ||= {}; b.scroll ||= {};
    if (!REFINAVEIS.includes(slot)) return b;
    if (nivel !== undefined && nivel !== null) b.refino[slot] = clampRef(nivel, refMax(slot));
    if (scroll !== undefined && scroll !== null) b.scroll[slot] = clampScroll(scroll);
    return b;
  }
  // Lê número digitado em qualquer idioma da interface, sempre com o MESMO resultado (trocar de idioma nunca muda o valor lido):
  //  "141.590" / "141,590" → 141590 (1 separador seguido de exatamente 3 dígitos = milhar, como o jogo mostra);
  //  "1.234.567" / "1,234,567" → 1234567; "1,234.5" (inglês) / "1.234,5" (pt/es/vi) → 1234.5 (o último separador é o decimal);
  //  "2,5" / "1.5" / "0.125" → decimal; "−4" → −4. Inválido → NaN.
  function lerNumero(s) {
    if (typeof s === "number") return s;
    let t = String(s ?? "").trim().replace(/[\s\u00a0\u202f]/g, "").replace(/[\u2212\u2013\u2014]/g, "-").replace(/^\+/, "");
    const neg = t[0] === "-"; if (neg) t = t.slice(1);
    if (!/^\d+(?:[.,]\d+)*$/.test(t)) return NaN;
    const iP = t.lastIndexOf("."), iV = t.lastIndexOf(","), seps = t.replace(/\d/g, "");
    let v;
    if (!seps) v = +t;
    else if (iP >= 0 && iV >= 0) {                                    // os dois: o último é o decimal, o outro é milhar
      const dec = iP > iV ? "." : ",", grp = dec === "." ? "," : ".", k = t.lastIndexOf(dec);
      const ip = t.slice(0, k), fp = t.slice(k + 1);
      if (fp.includes(grp) || ip.includes(dec) || !new RegExp("^\\d{1,3}(\\" + grp + "\\d{3})+$").test(ip)) return NaN;
      v = +(ip.split(grp).join("") + "." + fp);
    } else if (seps.length > 1) {                                     // o mesmo separador várias vezes: milhar
      if (!/^\d{1,3}([.,]\d{3})+$/.test(t)) return NaN;
      v = +t.replace(/[.,]/g, "");
    } else if (/^[1-9]\d{0,2}[.,]\d{3}$/.test(t)) v = +t.replace(/[.,]/, "");   // "141.590" / "141,590"
    else v = +t.replace(",", ".");                                     // "2,5" / "1.5" / "0.125"
    return neg ? -v : v;
  }
  // Inteiro digitado (arredonda). Inválido → null (quem chama mantém o valor anterior).
  const lerInt = s => { const n = lerNumero(s); return Number.isFinite(n) ? Math.round(n) : null; };
  const intEm = (x, mn, mx, pad) => { const n = lerInt(x); return n === null ? pad : Math.max(mn, Math.min(mx, n)); };
  // Sealed Extension da build: { slot: { max?:0..6, lines:[{ opt, grade, val }] } }. Opção desconhecida sai; valor fica em
  //  0..teto da opção; grau inválido vira null (desconhecido); no máximo 6 linhas (ou o máximo do item).
  //  Sem `cat`, só a forma; com `cat`, também tira slots vazios e corta pelas linhas do máximo do item.
  function sanearSelado(b, cat, avisos = []) {
    const obj = x => x && typeof x === "object" && !Array.isArray(x);
    if (b.sealed === undefined) return b;
    if (!obj(b.sealed)) { delete b.sealed; return b; }
    const out = {};
    for (const slot in b.sealed) {
      const sd = b.sealed[slot]; if (!obj(sd)) continue;
      if (!temSelado(slot)) { if (Array.isArray(sd.lines) && sd.lines.length) avisos.push(`Sealed Extension ${slot}: este tipo de item não tem Sealed Extension; linhas removidas.`); continue; }
      if (cat && !b.slots?.[slot]) continue;
      const o = {};
      if (sd.max !== undefined && sd.max !== null && sd.max !== "") { const m = intEm(sd.max, 0, SELADO_MAX, null); if (m !== null) o.max = m; }
      const mx = cat ? seladoMax({ slots:b.slots, sealed:{ [slot]:o } }, cat, slot) : null;   // sem catálogo não se sabe se o item tem máximo próprio
      const lim = mx === null ? SELADO_MAX : mx;
      const ls = (Array.isArray(sd.lines) ? sd.lines : []).filter(l => obj(l) && SELADO[l.opt]).map(l => {
        const op = SELADO[l.opt]; let v = lerNumero(l.val); if (!Number.isFinite(v)) v = 0;
        const v0 = v; v = Math.max(0, Math.min(op.cap, Math.round(v * 100) / 100));
        if (v !== v0) avisos.push(`Sealed Extension ${slot}: ${op.en} ${v0} ajustado para ${v}.`);
        return { opt:op.id, grade:SELADO_GRAUS.includes(l.grade) ? l.grade : null, val:v };
      });
      if (ls.length > lim) avisos.push(`Sealed Extension ${slot}: ${ls.length} linhas; o máximo é ${lim}.`);
      o.lines = ls.slice(0, lim);
      if (o.lines.length || o.max !== undefined) out[slot] = o;
    }
    if (Object.keys(out).length) b.sealed = out; else delete b.sealed;
    return b;
  }
  // Runas/[Addition] da build: { slot: { lines:[{ opt, grade?, val }] } }. Opção desconhecida sai; valor 0..teto;
  //  só nos slots que têm a mecânica (runas: arma; [Addition]: 5 roupas); no máximo 6 / 2 linhas.
  function sanearLinhas(b, cat, avisos = []) {
    const obj = x => x && typeof x === "object" && !Array.isArray(x);
    for (const campo in LINHAS_CAMPO) {
      if (b[campo] === undefined) continue;
      if (!obj(b[campo])) { delete b[campo]; continue; }
      const C = LINHAS_CAMPO[campo], out = {}, nome = campo === "runas" ? "Option Switch Runes" : "[Addition]";
      for (const slot in b[campo]) {
        const sd = b[campo][slot]; if (!obj(sd)) continue;
        if (!C.ok(slot)) { avisos.push(`${nome} ${slot}: este slot não tem ${nome}; linhas removidas.`); continue; }
        if (cat && !b.slots?.[slot]) continue;
        const vistos = new Set();
        const ls = (Array.isArray(sd.lines) ? sd.lines : []).filter(l => obj(l) && OPCOES[l.opt] && (campo !== "runas" || RUNA_OPCOES.includes(l.opt))).filter(l => {
          // [Addition]: a mesma opção não pode sair nas duas linhas (regra do jogo).
          if (campo !== "adicao") return true; if (vistos.has(l.opt)) { avisos.push(`${nome} ${slot}: ${OPCOES[l.opt].en} repetido nas duas linhas; a 2ª saiu.`); return false; } vistos.add(l.opt); return true;
        }).map(l => {
          const op = OPCOES[l.opt]; let v = lerNumero(l.val); if (!Number.isFinite(v)) v = 0;
          const v0 = v; v = Math.max(0, Math.min(op.cap, Math.round(v * 100) / 100));
          if (v !== v0) avisos.push(`${nome} ${slot}: ${op.en} ${v0} ajustado para ${v}.`);
          // Runa: grau (Lowest..Highest) e nível 0..10 ("[0 grade]" no tooltip; o valor cresce com o nível, teto ainda desconhecido).
          const nv = Math.max(0, Math.min(RUNA_NIVEL_MAX, Math.trunc(lerNumero(l.nivel)) || 0));
          return C.grau ? { opt:op.id, grade:SELADO_GRAUS.includes(l.grade) ? l.grade : null, nivel:nv, val:v } : { opt:op.id, val:v };
        });
        if (ls.length > C.max) avisos.push(`${nome} ${slot}: ${ls.length} linhas; o máximo é ${C.max}.`);
        if (ls.length) out[slot] = { lines:ls.slice(0, C.max) };
      }
      if (Object.keys(out).length) b[campo] = out; else delete b[campo];
    }
    return b;
  }
  // Saneamento único de qualquer build que entra na interface (carregar, importar, "usar simulação como atual").
  // Nunca lança exceção. Retorna { build, avisos }. Com `cat`, também passa por normalizarBuild (slots/ornamentos).
  function sanearBuild(build, cat) {
    const avisos = [];
    let b; try { b = JSON.parse(JSON.stringify(build && typeof build === "object" ? build : {})); } catch { b = {}; }
    const obj = x => x && typeof x === "object" && !Array.isArray(x);
    b.v = 3; for (const k of ["slots", "orn", "refino", "scroll", "band"]) if (!obj(b[k])) b[k] = {};
    if (typeof b.nome !== "string") b.nome = b.nome == null ? "Minha build" : String(b.nome);
    if (typeof b.epithet !== "string") b.epithet = b.epithet ? String(b.epithet) : "";
    if (b.pet && !b.guardian) { b.guardian = b.pet; delete b.pet; }
    if (!obj(b.guardian)) b.guardian = { pet:"none", skills:[] };
    if (typeof b.guardian.pet !== "string") b.guardian.pet = "none";
    b.guardian.skills = Array.isArray(b.guardian.skills) ? b.guardian.skills.filter(x => typeof x === "string").slice(0, 2) : [];
    const n0 = b.nivel; b.nivel = intEm(b.nivel, 0, NIVEL_MAX, 0);
    if (n0 !== undefined && n0 !== null && n0 !== "" && b.nivel !== +n0) avisos.push(`Nível ajustado para ${b.nivel}.`);
    const chi = obj(b.chi) ? b.chi : {}; b.chi = {};
    for (const a of ATRIBUTOS) b.chi[a] = intEm(chi[a], CHI_MIN, CHI_MAX, CHI_MIN);
    const ex = obj(b.elixir) ? b.elixir : {}, ep = obj(b.elixirP) ? b.elixirP : {};
    b.elixir = {}; b.elixirP = {};
    for (const a of ATRIBUTOS) {
      const vs = Array.isArray(ex[a]) ? ex[a] : [], ps = Array.isArray(ep[a]) ? ep[a] : null;
      b.elixir[a] = []; b.elixirP[a] = [];
      for (let i = 0; i < 10; i++) {
        let v = lerInt(vs[i]); if (v === null) v = 0;
        let p = ps ? !!ps[i] : false;
        // Build antiga sem a marca de premium: valor acima do máximo básico e até 500 só pode ser premium.
        if (!ps && !p && v > ELIXIR_MAX[i] && v <= PREMIUM_MAX) p = true;
        const v0 = v;
        if (p) v = Math.max(0, Math.min(PREMIUM_MAX, v)); else v = Math.max(ELIXIR_MIN, Math.min(ELIXIR_MAX[i], v));
        if (v !== v0) avisos.push(`Elixir ${a} nível ${i + 1}: ${v0} ajustado para ${v}.`);
        b.elixir[a].push(v); b.elixirP[a].push(p);
      }
    }
    const com = obj(b.comrade) ? b.comrade : {}; const res = Array.isArray(com.Res) ? com.Res : [];
    b.comrade = { ...com, Res:[0, 1, 2, 3].map(i => intEm(res[i], 0, COMRADE_MAX, 0)) };
    for (const k in b.band) { const q = intEm(b.band[k], 0, 5, 0); if (q) b.band[k] = q; else delete b.band[k]; }
    for (const s in b.refino) { if (!REFINAVEIS.includes(s)) { delete b.refino[s]; continue; } const n = lerInt(b.refino[s]); if (n === null) delete b.refino[s]; else b.refino[s] = clampRef(n, refMax(s)); }
    for (const s in b.scroll) { if (!REFINAVEIS.includes(s)) { delete b.scroll[s]; continue; } const n = lerInt(b.scroll[s]); if (n === null) delete b.scroll[s]; else b.scroll[s] = clampScroll(n); }
    for (const s in b.slots) if (typeof b.slots[s] !== "string" || !b.slots[s]) delete b.slots[s];
    for (const s in b.orn) b.orn[s] = Array.isArray(b.orn[s]) ? b.orn[s].map(x => typeof x === "string" ? x : "") : [];
    if (b.refTipo !== undefined && !obj(b.refTipo)) delete b.refTipo;
    sanearSelado(b, null, avisos); sanearLinhas(b, null, avisos);
    if (cat) { const r = normalizarBuild(b, cat); return { build:r.build, avisos:[...avisos, ...r.avisos] }; }
    return { build:b, avisos };
  }
  // Modo "Só o total" da interface: espalha um total pelos 10 níveis de um atributo (o motor só usa a soma).
  //  0..55 enche L1, L2… até o máximo; negativo usa até −99 por nível; acima de 55 usa o menor número de premiums em L1..Lk.
  const TOTAL_MIN = -990, TOTAL_MAX = 5000;
  function distribuirTotal(T) {
    T = Math.max(TOTAL_MIN, Math.min(TOTAL_MAX, Math.round(+T) || 0));
    const e = Array(10).fill(0), p = Array(10).fill(false), MX = ELIXIR_MAX, tot = MX.reduce((x, y) => x + y, 0);
    if (T < 0) { let r = T; for (let i = 0; i < 10 && r < 0; i++) { const d = Math.max(ELIXIR_MIN, r); e[i] = d; r -= d; } }
    else if (T <= tot) { let r = T; for (let i = 0; i < 10; i++) { const d = Math.min(MX[i], r); e[i] = d; r -= d; } }
    else {
      let k = 1; while (k < 10 && MX.slice(k).reduce((x, y) => x + y, 0) + PREMIUM_MAX * k < T) k++;
      const resto = T - MX.slice(k).reduce((x, y) => x + y, 0);
      for (let i = 0; i < 10; i++) { if (i < k) { p[i] = true; e[i] = i < k - 1 ? PREMIUM_MAX : resto - PREMIUM_MAX * (k - 1); } else e[i] = MX[i]; }
    }
    return { elixir:e, elixirP:p, total:T };
  }
  // ---------- Tela C sem nada equipado ----------
  // telaC = { valores:{ Life, Vital, AR, Def, Dodge, CKDmg, CKAR, CKDef, CKDodge }, foto:{ nivel, chi, elixir, elixirP, band, guardian, comrade } }.
  // A base é calculada UMA vez contra a foto (os pontos do momento em que a tela foi copiada) e vale igual para a build atual
  // e a simulação. Assim, mudar Chi, elixir ou nível depois muda o resultado (antes a base anulava a mudança).
  const TELAC_CHAVES = ["Life", "Vital", "AR", "Def", "Dodge", "CKDmg", "CKAR", "CKDef", "CKDodge", "Crit", "CritDmg"];   // Crit/Crit Dmg: o personagem pelado já tem um pouco (print 29/12: +5% e +10% sem itens)
  const TELAC_MAX = 99999999;                     // teto sensato para um valor da Tela C (sem itens): evita 1e30 importado/digitado
  function sanearTelaC(t) {
    if (!t || typeof t !== "object") return null;
    const fonte = t.valores && typeof t.valores === "object" ? t.valores : t;   // formato antigo: só os valores
    const valores = {};
    for (const k of TELAC_CHAVES) { const n = lerInt(fonte[k]); if (n !== null && n >= 0) valores[k] = Math.min(TELAC_MAX, n); }
    if (!Object.keys(valores).length) return null;
    const foto = t.foto && typeof t.foto === "object" ? sanearBuild({ nivel:t.foto.nivel, chi:t.foto.chi, elixir:t.foto.elixir, elixirP:t.foto.elixirP, band:t.foto.band, guardian:t.foto.guardian, comrade:t.foto.comrade }).build : null;
    return { valores, foto:foto ? { nivel:foto.nivel, chi:foto.chi, elixir:foto.elixir, elixirP:foto.elixirP, band:foto.band, guardian:foto.guardian, comrade:foto.comrade } : null, quando:typeof t.quando === "string" ? t.quando : "" };
  }
  const fotoDe = b => { const s = sanearBuild({ nivel:b.nivel, chi:b.chi, elixir:b.elixir, elixirP:b.elixirP, band:b.band, guardian:b.guardian, comrade:b.comrade }).build; return { nivel:s.nivel, chi:s.chi, elixir:s.elixir, elixirP:s.elixirP, band:s.band, guardian:s.guardian, comrade:s.comrade }; };
  function baseComTelaC(basePadrao, telaC, cat) {
    const base = JSON.parse(JSON.stringify(basePadrao)); const t = sanearTelaC(telaC);
    if (!t || !t.foto) return base;
    const so = { ...t.foto, v:3, slots:{}, orn:{}, epithet:"", refino:{}, scroll:{} };
    const rc = calcular(so, cat, basePadrao), r = rc.r;
    for (const k in t.valores) base[k] = (base[k] || 0) + t.valores[k] - r[k];
    if (t.valores.AR !== undefined) base.AR = basePadrao.AR + (t.valores.AR - r.AR) / (1 + (rc.S.ARPct || 0) / 100);
    if (t.valores.CKAR !== undefined) base.CKAR = basePadrao.CKAR + (t.valores.CKAR - r.CKAR) / (1 + (rc.S.CKARPct || 0) / 100);
    return base;
  }
  // Diferença entre duas telas (b − a) nas chaves numéricas.
  function diferenca(ra, rb) {
    const d = {};
    for (const k in rb) if (typeof rb[k] === "number" && typeof ra[k] === "number" && Math.abs(rb[k] - ra[k]) > 1e-9) d[k] = rb[k] - ra[k];
    return d;
  }
  // Prévia de troca: tela atual × tela com o item no slot.
  function simularTroca(build, cat, base, slot, itemId) {
    const e = equipar(build, cat, slot, itemId); if (!e.ok) return e;
    const a = calcular(build, cat, base).r, b = calcular(e.build, cat, base).r;
    return { ok:true, build:e.build, r:b, diff:diferenca(a, b) };
  }
  // De onde vem uma chave de efeito (ex.: "Crit").
  const contribuicoes = (resultado, chave) => resultado.fontes.filter(f => f.ef[chave]).map(f => ({ origem:f.origem, slot:f.slot, valor:f.ef[chave] }));

  // ---------- Força do item (só para ordenar o baú: mais forte à esquerda) ----------
  // Cada atributo é dividido por um valor "topo de linha" de hoje (ex.: Life 30.000 = 1 ponto) e os pontos se somam.
  // Armas: o dano base × (1 + Weapon Dmg) pesa mais (15.000 de golpe médio = 1 ponto). Sets: cada peça recebe a sua parte do bônus.
  // Drop, Exp, Gold, criação e refino não contam (não deixam o personagem mais forte em combate).
  const FORCA_TOPO = { Life:30000, Vital:30000, PCKDmg:30000, DmgFlat:60000, CKDmgFlat:60000, YYSB:15000, Res:20000, ResPct:20,
    Attr:1000, AttrPct:30, Str:1000, Ess:1000, Wis:1000, Con:1000, Dex:1000, Crit:300, CritDmg:400, CritDef:400, WD:300, WDflat:30000,
    YinDmg:20000, YangDmg:20000, SoulDmg:20000, BodyDmg:20000, PCKDef:30000, Def:30000, CKDef:30000, AbsHP:10, AbsVE:10,
    AtkSpd:120, Cooldown:80, CastTime:80, CC:40, MoveSpd:100, LifePct:65, VitalPct:65, MinArtPct:200, Crash:66, PhysRefl:50, CKRefl:50,
    PvpOffset:50, PvpDmgDown:80, MinWD:12500, MaxWD:12500, YinDmgPct:7, YangDmgPct:7, SoulDmgPct:7, BodyDmgPct:7, PhysDmgPct:35, CKDmgPct:35 };
  const forcaEf = ef => Object.entries(ef || {}).reduce((a, [k, v]) => a + (FORCA_TOPO[k] && +v > 0 ? +v / FORCA_TOPO[k] : 0), 0);
  function forcaItem(it, cat) {
    if (!it) return 0;
    let f = forcaEf(it.ef) + forcaEf(it.ef_arma) + forcaEf(it.ef_roupa);
    if (it.tipo === "arma" && it.dano_max) f += ((+it.dano_min || +it.dano_max) + +it.dano_max) / 2 * (1 + (+it.ef?.WD || 0) / 100) / 15000;
    const set = it.set && cat?.set ? cat.set(it.set) : null;
    if (set) { const n = Math.max(1, cat.itens.filter(x => x.set === it.set).length); f += set.linhas.reduce((a, l) => a + forcaEf(l), 0) / n; }
    return Math.round(f * 1000) / 1000;
  }

  // ---------- Limpar partes da build (vassourinha) ----------
  // Cada grupo devolve os itens para a bag e zera o que depende deles (ornamentos, refino, scroll, tipo de refino, selado).
  // "tudo" volta ao personagem vazio, mas mantém o nível e o nome da build.
  const LIMPAR_SLOTS = {
    armas:["arma", "arma2"], roupas:["Hat", "Jacket", "Pants", "Wristbands", "Boots"], deco:["Deco"],
    belongings:["Belonging1", "Belonging2"], bags:["Bag1", "Bag2", "Bag3", "Bag4"],
    relics:Array.from({ length:16 }, (_, i) => "R" + (i + 1)),
  };
  LIMPAR_SLOTS.itens = [].concat(...Object.values(LIMPAR_SLOTS));
  const LIMPAR_GRUPOS = [...Object.keys(LIMPAR_SLOTS), "epithet", "orn", "ref", "chi", "elixir", "yysb", "pet", "band", "tudo"];
  function limparBuild(build, grupo) {
    const b = sanearBuild(build).build;
    const tirar = lst => lst.forEach(s => { delete b.slots[s]; delete b.orn[s]; delete b.refino[s]; delete b.scroll[s]; if (b.refTipo) delete b.refTipo[s]; if (b.sealed) delete b.sealed[s]; if (b.runas) delete b.runas[s]; if (b.adicao) delete b.adicao[s]; });
    const enxugar = () => { for (const c of ["sealed", "runas", "adicao"]) if (b[c] && !Object.keys(b[c]).length) delete b[c]; };
    const zeraChi = () => { for (const a of ATRIBUTOS) b.chi[a] = CHI_MIN; };
    const zeraElixir = () => { for (const a of ATRIBUTOS) { b.elixir[a] = Array(10).fill(0); b.elixirP[a] = Array(10).fill(false); } };
    if (LIMPAR_SLOTS[grupo]) tirar(LIMPAR_SLOTS[grupo]);
    else if (grupo === "epithet") b.epithet = "";
    else if (grupo === "orn") b.orn = {};
    else if (grupo === "ref") { b.refino = {}; b.scroll = {}; delete b.refTipo; delete b.adicao; }
    else if (grupo === "chi") zeraChi();
    else if (grupo === "elixir") zeraElixir();
    else if (grupo === "yysb") b.comrade = { ...b.comrade, Res:[0, 0, 0, 0] };
    else if (grupo === "pet") b.guardian = { pet:"none", skills:[] };
    else if (grupo === "band") b.band = {};
    else if (grupo === "tudo") {
      tirar(Object.keys(b.slots)); b.slots = {}; b.orn = {}; b.refino = {}; b.scroll = {}; delete b.refTipo; delete b.sealed; delete b.runas; delete b.adicao;
      b.epithet = ""; zeraChi(); zeraElixir(); b.comrade = { Res:[0, 0, 0, 0] }; b.guardian = { pet:"none", skills:[] }; b.band = {};
    } else throw new Error("grupo de limpeza desconhecido: " + grupo);
    enxugar();
    return b;
  }
  // O que um grupo limparia agora (para desligar o botão quando não há nada).
  function temParaLimpar(build, grupo) { try { return JSON.stringify(limparBuild(build, grupo)) !== JSON.stringify(sanearBuild(build).build); } catch { return false; } }

  return { SEM_SELADO, temSelado, REF_MAX_ARMA, REF_MAX_ROUPA, SCROLL_MAX, refMax, SELADO_CONHECIDO, SELADO, SELADO_LISTA, SELADO_GRAUS, SELADO_MAX, COMBATE_CHAVES, seladoMax, sanearSelado, chiTotalNivel, ELIXIR_MAX, ELIXIR_MIN, PREMIUM_MAX, NIVEL_MAX, CHI_MIN, CHI_MAX, COMRADE_MAX, REF_ARMA_DANO, lerNumero, lerInt, sanearBuild, sanearLinhas, efLinhas, OPCOES, OPCOES_LISTA, RUNA_MAX, ADICAO_MAX, RUNA_CONHECIDO, RUNA_OPCOES, RUNA_NIVEL_MAX, ADICAO_VISTO, ADICAO_OPCOES, temRunas, temAdicao, limparBuild, temParaLimpar, forcaItem, FORCA_TOPO, LIMPAR_SLOTS, LIMPAR_GRUPOS, TELAC_CHAVES, TELAC_MAX, sanearTelaC, fotoDe, baseComTelaC, distribuirTotal, TOTAL_MIN, TOTAL_MAX,
    ATRIBUTOS, RES, LIMITES, REFINAVEIS, aceitaScroll, ORN_QTD, EFEITOS, CONV, CONV_N0, convPara, efOrn, linhasAtivas, valorTabela,
    coletar, calcular, calibrar, calibrarCatalogo, estadoRefino, normalizarBuild, equipar, slotsDoItem, escolherSlot, proximoVazio, moverSlot, definirRefino, diferenca, simularTroca, contribuicoes };
})();

export { Motor3 };
export default Motor3;
