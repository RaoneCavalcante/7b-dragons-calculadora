// Motor de cálculo da calculadora 9Dragons (regras medidas nos prints do personagem de referência)
const ATRIBUTOS = ["Str","Ess","Wis","Con","Dex"];
const RES = ["Yin","Yang","Soul","Body"];

const LIMITES = { AtkSpd:100, PhysRefl:100, CKRefl:100, CC:100, MoveSpd:125, Cooldown:50, CastTime:50 };

// Rótulos dos efeitos (para editor e listas)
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
  AttrPct:"Todos os atributos % (não altera a tela)", YinDmgPct:"Yin Damage %", YangDmgPct:"Yang Damage %", SoulDmgPct:"Soul Damage %", BodyDmgPct:"Body Damage %",
  CKCritDodge:"CK Crit Dodge %", CKBalance:"CK Balance %", PvpOffset:"PVP: ignora redução %", PvpDmgDown:"PVP: dano recebido −%", PvpCancel:"PVP: cancela redução %",
  MinArtPct:"Min Martial Art Dmg %", Crash:"Crash-Formation %", MinWD:"Min Weapon Damage", MaxWD:"Max Weapon Damage",
  AtkSuccess:"Attack Success", Evade:"Evade", PvpDuel:"PVP duelo −%", OffsetShield:"Offset-Shield %", DmgVsHeretic:"Dano vs Heretical %", DmgTakenDown:"Dano recebido −%",
};

const CONV = { LifeCon:25, VitalEss:35, CKWis:7.25, DefCon:20/3, DefStr:4/3, CKDefEss:10, CKDefWis:2, ARDex:16.5, CKARDex:22, DodgeDex:12, CKDodgeDex:16, KAR:55890, KCKAR:70940 };

function somar(S, ef, mult = 1) { for (const k in ef) S[k] = (S[k] || 0) + ef[k] * mult; }

function linhasAtivas(set, n) {
  if (!n) return 0;
  let melhor = 0;
  for (const k in set.ativacao) { const kk = +k; if (kk <= n) melhor = Math.max(melhor, kk === n || set.ativacao[k] ? set.ativacao[k] : 0); }
  // chave exata tem prioridade; senão a maior chave <= n
  if (set.ativacao[n] !== undefined) return set.ativacao[n];
  const ks = Object.keys(set.ativacao).map(Number).filter(k => k <= n).sort((a,b)=>b-a);
  return ks.length ? set.ativacao[ks[0]] : 0;
}

function efOrn(o, slot) { return (slot === "arma" ? o.ef_arma : o.ef_roupa) || o.ef || {}; }

function coletar(build, DB) {
  const S = {}; const fontes = [];
  const itemPorId = id => DB.itens.find(i => i.id === id);
  const contagem = {};
  for (const slot in build.slots) {
    const it = itemPorId(build.slots[slot]);
    if (!it || it.tipo === "arma2") continue;
    somar(S, it.ef);
    if (it.set) contagem[it.set] = (contagem[it.set] || 0) + 1;
  }
  const setsAtivos = [];
  for (const sid in contagem) {
    const set = DB.sets[sid]; if (!set) continue;
    const n = contagem[sid]; const ativas = Math.min(linhasAtivas(set, n), set.linhas.length);
    for (let i = 0; i < ativas; i++) somar(S, set.linhas[i]);
    if (set.ciano) for (const k in set.ciano) { const v = set.ciano[k][n]; if (v) S[k] = (S[k] || 0) + v; }
    setsAtivos.push({ id:sid, nome:set.nome, pecas:n, ativas, total:set.linhas.length });
  }
  for (const slot in (build.orn || {})) {
    if (!build.slots[slot]) continue;
    for (const oid of build.orn[slot]) { const o = DB.ornamentos.find(x => x.id === oid); if (o) somar(S, efOrn(o, slot)); }
  }
  const ep = DB.epithets.find(e => e.id === build.epithet); if (ep && ep.ef) somar(S, ep.ef);
  for (const bid in (build.band || {})) { const b = DB.band.find(x => x.id === bid); if (b) somar(S, b.ef, build.band[bid]); }
  const g = build.guardian || {}; const pet = DB.guardians.find(p => p.id === g.pet);
  if (pet && pet.id !== "none") {
    for (const sid of (g.skills || []).slice(0, 2)) {
      if (sid === "propria" && pet.propria) somar(S, pet.propria.ef);
      else if (!pet.semComuns && pet.rank >= 4) { const c = DB.guardianComuns.find(x => x.id === sid); if (c) somar(S, c.ef); }
    }
  }
  const elix = {};
  for (const a of ATRIBUTOS) elix[a] = (build.elixir?.[a] || []).reduce((x, y) => x + (+y || 0), 0);
  return { S, setsAtivos, elix };
}

// Calcula a tela sem base (base = 0); a base vem da calibração
function bruto(build, DB) {
  const { S, setsAtivos, elix } = coletar(build, DB);
  const verde = {}; for (const a of ATRIBUTOS) verde[a] = (S.Attr || 0) + (S[a] || 0);
  return { S, setsAtivos, elix, verde };
}

function calcular(build, DB, base) {
  const { S, setsAtivos, elix, verde: v0 } = bruto(build, DB);
  const verde = {}, tot = {};
  for (const a of ATRIBUTOS) { verde[a] = v0[a] + base.attr[a]; tot[a] = verde[a] + elix[a]; }
  const g = k => S[k] || 0;
  const r = {};
  r.Life = base.Life + CONV.LifeCon * tot.Con + g("Life") + g("LifeMed");
  r.Vital = base.Vital + CONV.VitalEss * tot.Ess + g("Vital") + g("VitalMed");
  r.CKDmg = base.CKDmg + CONV.CKWis * tot.Wis + g("PCKDmg") + g("CKDmgFlat") + g("YinDmg") + g("YangDmg") + g("SoulDmg") + g("BodyDmg") + 4 * g("YYSB") + g("CKDmgMed");
  r.Def = base.Def + CONV.DefCon * tot.Con + CONV.DefStr * tot.Str + g("Def") + g("PCKDef");
  r.CKDef = base.CKDef + CONV.CKDefEss * tot.Ess + CONV.CKDefWis * tot.Wis + g("CKDef") + g("PCKDef");
  r.AR = base.AR + CONV.ARDex * tot.Dex + g("AR") + g("ARPct") / 100 * CONV.KAR;
  r.CKAR = base.CKAR + CONV.CKARDex * tot.Dex + g("CKAR") + g("CKARPct") / 100 * CONV.KCKAR;
  r.Dodge = base.Dodge + CONV.DodgeDex * tot.Dex + g("Dodge");
  r.CKDodge = base.CKDodge + CONV.CKDodgeDex * tot.Dex + g("CKDodge");
  for (const k of ["Crit","CritDmg","CritDef","WD","AbsHP","AbsVE","AtkSpd","CastTime","Cooldown","PhysRefl","CKRefl","CKReflDown","CC","MoveSpd","PvpDef","BlockC"]) {
    let val = (base[k] || 0) + g(k);
    if (LIMITES[k] !== undefined) val = Math.min(val, LIMITES[k]);
    r[k] = val;
  }
  r.WDflat = g("WDflat");
  const pct = 1 + g("ResPct") / 100;
  RES.forEach((nm, i) => { r[nm] = ((build.comrade?.Res?.[i] || 0) + g("Res") + g(nm + "Res")) * pct; });
  r.ResPct = g("ResPct");
  r.util = { Drop:g("Drop"), Exp:g("Exp"), Gold:g("Gold"), Refine:g("Refine"), Create:g("Create"), KFExp:g("KFExp"), YYSB:g("YYSB"), YinDmgPct:g("YinDmgPct") };
  return { r, verde, elix, tot, setsAtivos, S };
}

// Base = tela de referência − contribuição dos itens da build de referência
function calibrar(buildRef, tela, DB) {
  const zero = { attr:{Str:0,Ess:0,Wis:0,Con:0,Dex:0}, Life:0, Vital:0, CKDmg:0, Def:0, CKDef:0, AR:0, CKAR:0, Dodge:0, CKDodge:0 };
  const { verde } = bruto(buildRef, DB);
  for (const a of ATRIBUTOS) zero.attr[a] = tela[a] - verde[a];
  const semBase = calcular(buildRef, DB, zero).r;
  const base = JSON.parse(JSON.stringify(zero));
  for (const k of ["Life","Vital","CKDmg","Def","CKDef","Dodge","CKDodge","AR","CKAR"]) base[k] = tela[k] - semBase[k];
  for (const k of ["Crit","CritDmg","CritDef","WD","AbsHP","AbsVE","PvpDef","BlockC","CKReflDown"]) base[k] = tela[k] - (semBase[k] || 0);
  return base;
}

if (typeof module !== "undefined") module.exports = { efOrn, ATRIBUTOS, RES, EFEITOS, LIMITES, CONV, calcular, calibrar, coletar };
