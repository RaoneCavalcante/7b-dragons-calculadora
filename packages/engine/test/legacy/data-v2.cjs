// Dados do personagem de referência (9Dragons Awaken), lidos dos tooltips enviados.
// Chaves de efeito: veja EFEITOS em engine.js
const SETS = {
  dragon_slayer: { nome: "Tormented Justice Dragon Slayer (M)", ativacao: {1:1,2:3,3:5,4:7,5:10},
    linhas: [{Life:25000},{Vital:20000},{Crit:180},{CritDmg:60},{Res:5000},{AtkSpd:90},{CastTime:50,Cooldown:50},{CritDmg:100},{CKDmgFlat:20000},{WD:100}],
    ciano: { PvpDef:{2:1,3:2,4:3.5,5:7.5}, CastTime:{1:1,2:2,3:3,4:4,5:5} } },
  red_xmas_bag: { nome: "Red Christmas Bag", ativacao:{2:4}, linhas:[{YYSB:720},{Res:1100},{Exp:26},{Crit:50}] },
  azure_bag: { nome: "Azure Thunder Dragon's Scale Bag", ativacao:{2:5}, linhas:[{Life:32500},{YYSB:2000},{Res:5000},{AttrPct:50},{Drop:30}] },
  xmas_deco: { nome: "[2026] Blessed Christmas Costume", ativacao:{1:6}, linhas:[{Life:32500},{Attr:1200},{WD:1200},{YYSB:12000},{Res:30000},{ResPct:25}] },
  earrings: { nome: "Ho Hyang / Chulmok Earrings", ativacao:{2:9}, linhas:[{Drop:100},{Attr:1200},{WD:220},{CritDmg:400},{Crit:250},{PCKDmg:25000},{Res:20000},{YYSB:22000},{CC:30}] },
  double_dragon: { nome: "Double Dragon", ativacao:{2:6}, linhas:[{PCKDmg:30000},{CritDmg:500},{WD:350},{CritDef:350},{YYSB:15000},{Res:15000}] },
  book_underworld: { nome: "Book of the Underworld (True)", ativacao:{1:5}, linhas:[{CritDmg:220},{CC:25},{Res:20000},{WD:70},{Life:30000}] },
  soul_reaper: { nome: "Soul Reaper [True]", ativacao:{2:5}, linhas:[{Life:32500},{PCKDmg:15000},{YYSB:15000},{CritDmg:170},{Crit:150}] },
  epic_hairpin: { nome: "[Epic] Hairpins", ativacao:{2:6}, linhas:[{Life:32500},{YinDmg:10000},{PCKDmg:30000},{YYSB:15000},{CritDmg:200},{Crit:150}] },
  hainan4: { nome: "Hainan [4]", ativacao:{2:9}, linhas:[{CritDef:150},{PCKDmg:24000},{AbsHP:9},{YYSB:15000},{Life:32500},{WD:200},{Attr:800},{Res:10000},{CritDmg:400}] },
  blue_snake: { nome: "Blue Snake", ativacao:{2:7}, linhas:[{Life:30000},{CC:30},{PCKDmg:25000},{CritDmg:250},{Drop:150},{Res:5000},{YYSB:10000}] },
  dark_dragon: { nome: "Dark Dragon (trio)", ativacao:{2:3,3:8}, linhas:[{PCKDmg:15000},{WD:150},{Crit:150},{YinDmgPct:20},{YangDmgPct:20},{SoulDmgPct:20},{BodyDmgPct:20},{CritDmg:250}] },
  blood_sky: { nome: "[Blood Sky] Fallen Deity", ativacao:{1:2,2:6}, linhas:[{Attr:600},{Exp:150},{Drop:150},{CritDmg:250},{Crit:150},{PCKDmg:25000}] },
  frozen: { nome: "Frozen Statues (trio)", ativacao:{1:3,3:12}, linhas:[{PhysRefl:50},{CKRefl:50},{YinDmg:12000},{CritDmg:280},{MinArtPct:180},{PvpOffset:50},{Crit:192},{Crash:66},{YYSB:20000},{WD:200},{MinWD:7800},{MaxWD:12500}] },
};

const Y6 = "Extensão: Yin Damage 7% ×6";
// tipos de slot: arma, arma2, Hat, Jacket, Pants, Boots, Wristbands, Deco, Bag, Belonging, Relic
const ITENS = [
  { id:"spear", nome:"Dark Soul Spear +18", tipo:"arma", orn:"arma",
    ef:{WD:200, Life:15000, Vital:15000, Crit:150, CritDmg:210, CritDef:20, AR:-28, Drop:16},
    nota:"Weapon Dmg 180% + 20% do +2 (medido). Base 8.266~15.122 +101.450 (refino). Opções: Max/Min Weapon Dmg +25/20%, Phys Dmg +20%. Skill Flaming Sunlight Spear." },
  { id:"sword", nome:"Black Dragon Blood Scale Sword", tipo:"arma2", ef:{},
    nota:"Arma secundária: atributos não contam. Buff Thunder God's Vital Energy (10 s: 3× Extreme Critical/Attack, Crit Dmg +150%)." },
  { id:"ds_hat", nome:"Dragon Slayer Hat +15", tipo:"Hat", set:"dragon_slayer", orn:"roupa",
    ef:{AbsVE:6, Res:1500, PhysRefl:55, CKDmgFlat:11000, CKDmgPct:30, CKDef:225, CKAR:750, CKDmgPct2:15, LifePct:10, BodyRes:70, PvpDef:1.5, Dodge:10, LifeMed:876, CKDmgMed:6970} },
  { id:"ds_jacket", nome:"Dragon Slayer Jacket +15", tipo:"Jacket", set:"dragon_slayer", orn:"roupa",
    ef:{CritDef:250, Life:21000, Vital:17000, Res:1500, CC:20, CKDef:750, VitalPct:15, VitalMed:295, CKCritDodge:15, ARPct:10, BodyRes:70, PvpDef:1.5} },
  { id:"ds_pants", nome:"Dragon Slayer Pants +15", tipo:"Pants", set:"dragon_slayer", orn:"roupa",
    ef:{Attr:300, PvpDef:31.5, Def:14000, CritDmg:80, Crit:100, CKDef:600, Life:1500, Vital:1500, CKCritDodge:15, Con:20, YangDmg:70} },
  { id:"ds_boots", nome:"Dragon Slayer Boots +15", tipo:"Boots", set:"dragon_slayer", orn:"roupa",
    ef:{MoveSpd:165, Dodge:2200, CKAR:2800, Attr:200, CritDef:175, CKDef:375, CKDodge:1500, AbsHP:1, WDflat:160, PvpDef:1.5} },
  { id:"ds_wrist", nome:"Dragon Slayer Wristbands +15", tipo:"Wristbands", set:"dragon_slayer", orn:"roupa",
    ef:{PvpOffset:40, BlockC:3000, CKReflDown:55, WD:70, CKBalance:50, CKDef:150, Crit:15, Wis:15, CKARPct:10, BodyRes:70, PvpDef:1.5} },
  { id:"xmas_deco", nome:"[2026] Blessed Christmas Costume (7 dias)", tipo:"Deco", set:"xmas_deco", orn:"deco",
    ef:{Life:32500, PCKDmg:30000, CritDmg:800, Crit:300, PCKDef:30000}, nota:"Temporário. 2 espaços de ornamento (expansível a 4)." },
  { id:"red_bag1", nome:"Red Christmas Bag 1 (M)", tipo:"Bag", set:"red_xmas_bag", ef:{Life:4900, Vital:4900, CritDef:210, Attr:550, YangDmg:2100} },
  { id:"red_bag2", nome:"Red Christmas Bag 2 (M)", tipo:"Bag", set:"red_xmas_bag", ef:{Life:4900, Vital:4900, CritDef:210, Attr:550, YangDmg:2100} },
  { id:"azure3", nome:"Azure Thunder Dragon's Scale Bag (M,3)", tipo:"Bag", set:"azure_bag", ef:{CritDmg:180, PCKDmg:15000, CritDef:150, WD:100, AbsHP:4} },
  { id:"azure4", nome:"Azure Thunder Dragon's Scale Bag (M,4)", tipo:"Bag", set:"azure_bag", ef:{CritDmg:180, PCKDmg:15000, CritDef:150, WD:100, AbsHP:4} },
  { id:"hohyang", nome:"Ho Hyang's Earrings", tipo:"Belonging", set:"earrings", ef:{Life:32000, CritDef:250, YinDmg:20000, AbsHP:6, AtkSpd:100}, nota:Y6 },
  { id:"chulmok", nome:"Chulmok's Earrings", tipo:"Belonging", set:"earrings", ef:{Life:32000, CritDef:250, SoulDmg:20000, PCKDef:25000, Cooldown:100}, nota:Y6 },
  { id:"dd_emblem", nome:"Double Dragon Emblem", tipo:"Relic", set:"double_dragon", ef:{Life:32500, Attr:500, CritDmg:300, Crit:200, CritDef:200}, nota:Y6 },
  { id:"dd_orb", nome:"Double Dragon Orb", tipo:"Relic", set:"double_dragon", ef:{Life:32500, Attr:500, Crit:200, PCKDmg:25000, WD:200}, nota:Y6 },
  { id:"book", nome:"Book of the Underworld (True)", tipo:"Relic", set:"book_underworld", ef:{Life:30000, PCKDmg:15000, CritDef:350, Crit:220, Res:30000}, nota:Y6 },
  { id:"ice_jewel", nome:"[Ice Crystal] Ice Dragon Jewel", tipo:"Relic", ef:{Attr:800, YinDmg:30000, SoulDmg:30000}, nota:Y6 },
  { id:"sr_lantern", nome:"Soul Reaper Lantern [True]", tipo:"Relic", set:"soul_reaper", ef:{WD:200, Attr:900, Crit:200, AbsHP:9, CritDef:400}, nota:Y6 },
  { id:"sr_fan", nome:"Soul Reaper Fan [True]", tipo:"Relic", set:"soul_reaper", ef:{CritDmg:180, Res:3000, Life:32500, PCKDmg:25000, CC:35}, nota:Y6 },
  { id:"seo_hairpin", nome:"[Epic] Seo Hwarang's Hairpin", tipo:"Relic", set:"epic_hairpin", ef:{WD:200, Attr:1000, Crit:200, AbsHP:9, CC:35}, nota:Y6 },
  { id:"tp_hairpin", nome:"[Epic] Third Princess' Hairpin", tipo:"Relic", set:"epic_hairpin", ef:{CritDmg:150, Res:20000, DmgFlat:32500, PCKDmg:25000, CritDef:400}, nota:Y6 },
  { id:"hainan_seal", nome:"Hainan Seal [4]", tipo:"Relic", set:"hainan4", ef:{WD:150, CC:25, Crit:175, Life:32500, CritDef:300}, nota:Y6 },
  { id:"hainan_sheath", nome:"Hainan Sword Sheath [4]", tipo:"Relic", set:"hainan4", ef:{CritDmg:150, Res:5000, Life:32500, PCKDmg:24000, Crit:175}, nota:Y6 },
  { id:"bs_pendant", nome:"Blue Snake Truth Pendant", tipo:"Relic", set:"blue_snake", ef:{CritDmg:200, Res:5000, PCKDmg:25000, Life:32500, Crit:150}, nota:Y6 },
  { id:"bs_ring", nome:"Blue Snake Creation Ring", tipo:"Relic", set:"blue_snake", ef:{WD:200, Attr:250, Crit:150, Life:32500, CritDef:450}, nota:Y6 },
  { id:"dd_gold", nome:"Dark Dragon Gold Plate", tipo:"Relic", set:"dark_dragon", ef:{Attr:1000, YYSB:15000, CC:25}, nota:Y6 },
  { id:"dd_iron", nome:"Dark Dragon Iron Plate", tipo:"Relic", set:"dark_dragon", ef:{Life:30000, Crit:150, CritDef:300, Res:20000, ResPct:10}, nota:Y6 },
  { id:"bs_beads", nome:"[Blood Sky] Prayer Beads of the Fallen Deity", tipo:"Relic", set:"blood_sky", ef:{PCKDmg:30000, WD:300, Res:2500, CritDef:200, Life:32500}, nota:Y6 },
  { id:"frozen_carp", nome:"Frozen Carp Statue", tipo:"Relic", set:"frozen", ef:{Life:30000, Vital:30000, Attr:600, CritDef:220, Crit:170}, nota:Y6 },
];

// Ornamentos: alvo = "roupa", "arma" ou "ambos". Os de "ambos" dão efeitos diferentes conforme a peça.
const ORNAMENTOS = [
  { id:"orn_res", nome:"Ornamento YYSB 1.000 / Resist. 2.000", alvo:"roupa", ef_roupa:{YYSB:1000, Res:2000} },
  { id:"orn_arma", nome:"Ornamento P/CK Dmg 7.500 / YYSB 2.500", alvo:"arma", ef_arma:{PCKDmg:7500, YYSB:2500} },
  { id:"xmas_bead", nome:"Christmas Bead", alvo:"ambos", ef_arma:{YYSB:1250}, ef_roupa:{Res:850} },
  { id:"xmas_snow", nome:"Christmas Snow Bead", alvo:"ambos", ef_arma:{YYSB:3500, CritDmg:30}, ef_roupa:{Res:2500, Life:2500} },
];

const EPITHETS = [
  { id:"abyssal", nome:"Abyssal Hell Epithet", ef:{YYSB:6000, Crit:200, CritDmg:350, ResPct:10, WD:200} },
  { id:"ep_0", nome:"Diamond Art of Protection", ef:null },
  { id:"ep_1", nome:"Unconquerable Strength", ef:null },
  { id:"ep_2", nome:"[2024] Christmas Epithet", ef:null },
  { id:"ep_3", nome:"2024 Ghost Star Epithet", ef:null },
  { id:"ep_4", nome:"Ice Destroying Inner Spirit", ef:null },
  { id:"ep_5", nome:"Blood Stained Dungeon", ef:null },
  { id:"ep_6", nome:"Conqueror of Thousand", ef:null },
  { id:"ep_7", nome:"Beast Clan's Sealed Gate", ef:null },
  { id:"ep_8", nome:"2025 New Year Epithet", ef:null },
  { id:"ep_9", nome:"Ghost Ship of the ...", ef:null },
  { id:"ep_10", nome:"Infinite Spring Epithet", ef:null },
  { id:"ep_11", nome:"Nirvana Epithet", ef:null },
  { id:"ep_12", nome:"Slaying Epithet", ef:null },
  { id:"ep_13", nome:"Killer of Shuan Mian", ef:null },
  { id:"ep_14", nome:"Killer of Shao Yu-Lang", ef:null },
  { id:"ep_15", nome:"Golden Wind Smasher", ef:null },
  { id:"ep_16", nome:"Blood Writing Threat", ef:null },
  { id:"ep_17", nome:"Killer of True General Wei", ef:null },
  { id:"ep_18", nome:"Martial Arts for the Dead", ef:null },
  { id:"ep_19", nome:"Killer of Beasts", ef:null },
  { id:"ep_20", nome:"Exceptional Northern Sky", ef:null },
];

const GUARDIANS = [
  { id:"none", nome:"Nenhum", rank:0, skills:[] },
  { id:"violet", nome:"Violet Spirit Demon", rank:6, propria:{ nome:"Violet Spirit Demon (180)", ef:{YYSB:15000, Res:25000, ResPct:10, Life:32500, DmgVsHeretic:15, DmgTakenDown:10} } },
  { id:"redlegend", nome:"Three Legged Red Legend", rank:5, propria:{ nome:"Soft Warm Aura (180, 60 min)", ef:{YangDmg:19000, Crit:170, CritDmg:140, PCKDmg:11000, Res:2900, CritDef:95} } },
  { id:"ghostcap", nome:"Ghost Captain", rank:4, propria:{ nome:"Ghost Captain (90)", ef:{Life:20000, Res:1000, CritDef:50, Crit:100, CritDmg:100, YYSB:3000} } },
  { id:"bear", nome:"Black Bear", rank:1, propria:{ nome:"YYSB Skill (90)", ef:{YYSB:200, Res:100, Life:1000} }, semComuns:true },
];
const GUARDIAN_COMUNS = [
  { id:"duel", nome:"Duel Skill", ef:{PCKDmg:4000, PvpCancel:20, Crit:32} },
  { id:"defense", nome:"Defense Skill", ef:{PvpDmgDown:28, CritDef:40, PCKDef:4000, Life:8000} },
  { id:"velocity", nome:"Velocity Skill", ef:{CritDmg:25, AtkSpd:16, Cooldown:8} },
  { id:"growth", nome:"Growth Skill", ef:{Exp:150, KFExp:150} },
  { id:"fortune", nome:"Fortune Skill", ef:{Drop:40, MoveSpd:40} },
];

const BAND = [
  { id:"b_atk", nome:"Physical/CK Attack", ef:{PCKDmg:200} },
  { id:"b_yysb", nome:"YYSB Damage", ef:{YYSB:100} },
  { id:"b_def", nome:"Physical/CK Defense", ef:{PCKDef:200} },
  { id:"b_res", nome:"All Resistance", ef:{Res:30} },
  { id:"b_crit", nome:"Critical Hit Chance", ef:{Crit:6} },
  { id:"b_critpow", nome:"Critical Hit Power", ef:{CritDmg:6} },
  { id:"b_life", nome:"Max Life", ef:{Life:800} },
  { id:"b_vital", nome:"Max Vital Energy", ef:{Vital:600} },
  { id:"b_success", nome:"Attack Success", ef:{AtkSuccess:600} },
  { id:"b_attr", nome:"Attributes", ef:{Attr:7} },
  { id:"b_evade", nome:"Evade", ef:{Evade:6} },
  { id:"b_refl", nome:"Damage Reflection", ef:{PhysRefl:2, CKRefl:2} },
  { id:"b_pvp", nome:"Total Damage (PVP)", ef:{PvpDuel:2} },
  { id:"b_move", nome:"Movement Speed", ef:{MoveSpd:10} },
  { id:"b_aspd", nome:"Attack Speed", ef:{AtkSpd:1} },
  { id:"b_recast", nome:"Recast Time", ef:{CastTime:1} },
  { id:"b_cool", nome:"Cooldown", ef:{Cooldown:1} },
  { id:"b_offset", nome:"Offset-Shield", ef:{OffsetShield:1} },
  { id:"b_crash", nome:"Crash-Formation", ef:{Crash:1} },
  { id:"b_exp", nome:"Bonus Experience", ef:{Exp:10} },
  { id:"b_drop", nome:"Item Drop Chance", ef:{Drop:20} },
  { id:"b_gold", nome:"Gold Drop", ef:{Gold:12} },
  { id:"b_refine", nome:"Refinement Success", ef:{Refine:10} },
  { id:"b_create", nome:"Create Success", ef:{Create:10} },
  { id:"b_kfexp", nome:"Kung Fu Experience", ef:{KFExp:10} },
];

// Build atual do personagem de referência (tela C completa, 22/12/2026)
const BUILD_REF = {
  nome: "Personagem de referência (atual)",
  slots: {
    arma:"spear", arma2:"sword", Hat:"ds_hat", Jacket:"ds_jacket", Pants:"ds_pants", Boots:"ds_boots", Wristbands:"ds_wrist", Deco:"xmas_deco",
    Bag1:"red_bag1", Bag2:"red_bag2", Bag3:"azure3", Bag4:"azure4", Belonging1:"hohyang", Belonging2:"chulmok",
    R1:"dd_emblem", R2:"dd_orb", R3:"book", R4:"ice_jewel", R5:"sr_lantern", R6:"sr_fan", R7:"seo_hairpin", R8:"tp_hairpin",
    R9:"hainan_seal", R10:"hainan_sheath", R11:"bs_pendant", R12:"bs_ring", R13:"dd_gold", R14:"dd_iron", R15:"bs_beads", R16:"frozen_carp",
  },
  orn: { arma:["orn_arma","orn_arma","orn_arma","orn_arma"], Hat:["orn_res","orn_res","orn_res","orn_res"], Jacket:["orn_res","orn_res","orn_res","orn_res"],
    Pants:["orn_res","orn_res","orn_res","orn_res"], Boots:["orn_res","orn_res","orn_res","orn_res"], Wristbands:["orn_res","orn_res","orn_res","orn_res"], Deco:["",""] },
  epithet: "abyssal",
  elixir: { Str:[500,400,4,3,0,0,3,5,6,0], Ess:[500,500,-3,-9,3,6,5,6,-11,-11], Wis:[500,500,4,-5,3,4,3,6,-3,-12], Con:[500,500,1,2,5,5,3,3,4,-12], Dex:[500,400,4,4,-8,4,6,6,-13,-12] },
  band: { b_yysb:2, b_life:1, b_exp:5, b_drop:5, b_create:5 },
  guardian: { pet:"none", skills:[] },
  comrade: { Res:[23736,23627,23627,23627], LifeTransfer:10000, VitalTransfer:5000 },
};

// Tela C do personagem de referência com tudo equipado (referência para calibrar)
const TELA_REF = { Str:11422, Ess:11533, Wis:11905, Con:11991, Dex:11980,
  Life:1088216, Vital:547830, CKDmg:1305931, AR:223985, Def:172374, Dodge:157187, CKAR:287289, CKDef:210177, CKDodge:207971,
  Crit:3690, CritDmg:5090, CritDef:4985, WD:4210, AbsHP:43, AbsVE:7, AtkSpd:100, CastTime:50, Cooldown:50,
  PhysRefl:100, CKRefl:50, CKReflDown:55, CC:100, MoveSpd:125, PvpDef:45, BlockC:3000,
  Yin:381837, Yang:381679, Soul:381679, Body:381998 };

if (typeof module !== "undefined") module.exports = { SETS, ITENS, ORNAMENTOS, EPITHETS, GUARDIANS, GUARDIAN_COMUNS, BAND, BUILD_REF, TELA_REF };
