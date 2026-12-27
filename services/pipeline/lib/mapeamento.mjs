// Linha de tooltip (texto em inglês, como aparece no jogo) → chaves de efeito do motor (Motor3.EFEITOS).
// Determinístico e testável: o agente de visão só TRANSCREVE as linhas; quem decide a chave é esta tabela.
// Linha sem regra (ou de opção [grau], requisito, durabilidade…) não vira número: vai para `nota`.
//
// Regras herdadas da v4 (packages/engine/API.md + pacotes já transcritos):
//  - "X/10000"                → X/100 (%)            ex.: Critical Rate 11000/10000 → Crit 110
//  - "N/1000 absorbed into …" → AbsHP / AbsVE = N/10 ex.: 60/1000 → AbsHP 6
//  - "Physical/Chi Kung …"    → par físico+CK numa chave só (PCKDmg, PCKDef) ou nas duas (PhysRefl+CKRefl, PhysDmgPct+CKDmgPct)
//  - Crit Rate vindo do site (enku-mido, em %) → ×10 (use origem "site")
//  - Sealed Extension só em Relic/Belonging; refino de roupa ≤ +15, arma ≤ +18 + scroll 1/2 (conferido em validarExtracao)
//
// CONVENÇÕES UNIFICADAS (QA de integração, dez/2026 — valem para o pipeline, para o cadastro manual e para o dedupe):
//  C1. "Reduce Skill Cooldown/Recast N%" é UMA linha do jogo → só `Cooldown N` (nunca CastTime junto).
//      "Reduce Skill Re-casting time N%" → `CastTime N`. Quando o item tem as duas linhas, cada uma vai para a sua
//      chave (ex.: God of Wind = CastTime 10 + Cooldown 20). O site enku-mido lista "Recast" separado, mas é a mesma
//      linha do jogo (já registrado nas notas do pacote enku-2026-12).
//  C2. ef CANÔNICO de arma (o que o pipeline cadastra, como os itens de dez/2026) = só as linhas FIXAS do tooltip no
//      refino_ref/scroll_ref documentados. As opções "[X][N grade]" são sorteadas por drop → vão para a nota, não
//      para o ef. O bônus de Weapon Damage do scroll também NÃO entra (o tooltip não mostra a linha).
//  C3. Itens medidos de um personagem real (ex.: Dark Soul Spear do pacote base) somam opções [grau] + bônus de WD do
//      scroll no ef. Para não virar conflito, o dedupe compara a leitura nas DUAS formas: canônica (C2) e
//      "completa" (C2 + opções [grau] mapeadas + SCROLL_WD[scroll_ref]). Bate com qualquer uma → duplicado.
//      Isso não muda nenhum dado existente.
//  C4. Desde 26/12/2026 as Option Switch Runes ficam na build de cada jogador, então a arma do pacote base guarda só
//      C2 + WD do scroll. O dedupe também compara essa forma ("scroll").

const N = "([+-]?[\\d.,]+)";
const num = s => Number(String(s).replace(/,/g, ""));
const R = (re, fn) => ({ re: new RegExp(re, "i"), fn });

// Ordem importa: a primeira regra que casar vence (as mais específicas primeiro).
export const REGRAS = [
  R(`^${N}\\s*/\\s*1000 of Damage absorbed into Life`, m => ({ AbsHP: num(m[1]) / 10 })),
  R(`^${N}\\s*/\\s*1000 of Damage absorbed into Vital`, m => ({ AbsVE: num(m[1]) / 10 })),
  R(`^Critical Rate increases by ${N}\\s*/\\s*10000`, m => ({ Crit: num(m[1]) / 100 })),
  R(`^Critical Dodge Rate increased by ${N}\\s*/\\s*10000`, m => ({ CritDodge: num(m[1]) / 100 })),
  R(`^Chi Kung Critical Dodge Rate increased by ${N}\\s*/\\s*10000`, m => ({ CKCritDodge: num(m[1]) / 100 })),
  R(`^\\(PVP\\)\\s*${N}\\s*/\\s*10000 dmg decrease`, m => ({ PvpDmgDown: num(m[1]) / 100 })),
  R(`^Critical Rate ${N}\\s*%$`, (m, o) => ({ Crit: o.origem === "site" ? num(m[1]) * 10 : num(m[1]) })),
  R(`^Damage increases by ${N}% on Critical Hit`, m => ({ CritDmg: num(m[1]) })),
  R(`^Critical Defense increases by ${N}%`, m => ({ CritDef: num(m[1]) })),
  R(`^Weapon Damage increased by ${N}%`, m => ({ WD: num(m[1]) })),
  R(`^Maximum Life increases by ${N}%`, m => ({ LifePct: num(m[1]) })),
  R(`^Maximum Life increases by ${N}`, m => ({ Life: num(m[1]) })),
  R(`^Max(?:imum)?\\.? Vital Energy increase[sd]? (?:by )?${N}%`, m => ({ VitalPct: num(m[1]) })),
  R(`^Max(?:imum)?\\.? Vital Energy increase[sd]? (?:by )?${N}`, m => ({ Vital: num(m[1]) })),
  R(`^All Attri(?:bution|butes) (?:increases|raised) by ${N}%`, m => ({ AttrPct: num(m[1]) })),
  R(`^All Attri(?:bution|butes) (?:increases|raised) by ${N}`, m => ({ Attr: num(m[1]) })),
  R(`^All Resistance increases by ${N}%`, m => ({ ResPct: num(m[1]) })),
  R(`^All Resistance increases by ${N}`, m => ({ Res: num(m[1]) })),
  R(`^(Yin|Yang|Soul|Body) Resistance increases by ${N}`, m => ({ [cap(m[1]) + "Res"]: num(m[2]) })),
  R(`^(Yin|Yang|Soul|Body) Damage increases by ${N}%`, m => ({ [cap(m[1]) + "DmgPct"]: num(m[2]) })),
  R(`^(Yin|Yang|Soul|Body) Damage increases by ${N}`, m => ({ [cap(m[1]) + "Dmg"]: num(m[2]) })),
  R(`^Increases YYSB Damage by ${N}`, m => ({ YYSB: num(m[1]) })),
  R(`^Physical/Chi Kung Damage reflection ${N}%`, m => ({ PhysRefl: num(m[1]), CKRefl: num(m[1]) })),
  R(`^Physical/Chi Kung Damage ${N}% increase`, m => ({ PhysDmgPct: num(m[1]), CKDmgPct: num(m[1]) })),
  R(`^Physical/Chi Kung Damage increases by ${N}`, m => ({ PCKDmg: num(m[1]) })),
  R(`^Physical/(?:CK|Chi Kung) Defense increases by ${N}`, m => ({ PCKDef: num(m[1]) })),
  R(`^Chi Kung Defense increased by ${N}`, m => ({ CKDef: num(m[1]) })),
  R(`^Chi Kung Damage increased by ${N}`, m => ({ CKDmgFlat: num(m[1]) })),
  R(`^Attack Speed increases by ${N}%`, m => ({ AtkSpd: num(m[1]) })),
  R(`^Reduce Skill Cooldown/Recast by ${N}%`, m => ({ Cooldown: num(m[1]) })),
  R(`^Reduce Skill Re-?casting time by ${N}%`, m => ({ CastTime: num(m[1]) })),
  R(`^Resists the occurrence of one or more crowd control effects at a ${N}% chance`, m => ({ CC: num(m[1]) })),
  R(`^Increased every Item Drop Rate by ${N}%`, m => ({ Drop: num(m[1]) })),
  R(`^Level up faster with a ${N}% increase on Exp`, m => ({ Exp: num(m[1]) })),
  R(`^Attack Rat(?:e|ing) increases by ${N}%`, m => ({ ARPct: num(m[1]) })),
  R(`^Attack Rate ${N}$`, m => ({ AR: num(m[1]) })),
  R(`^Dodge \\+?${N}$`, m => ({ Dodge: num(m[1]) })),
];
function cap(s) { return s[0].toUpperCase() + s.slice(1).toLowerCase(); }

// Bônus de Weapon Damage (%) que o scroll soma à arma (não aparece como linha no tooltip). +2 = 20% medido na Dark Soul
// Spear (base: "Weapon Dmg 180% + 20% do +2"). +1 ainda não medido → null (a forma "completa" não é calculada).
export const SCROLL_WD = { 0: 0, 1: null, 2: 20 };
// Prefixo de opção sorteada: "[Medium][0 grade] …", "[Highest][3 grade] …".
const OPCAO_GRAU = /^\[[^\]]+\]\s*\[\s*\d+\s*grade\s*\]\s*/i;

// Linhas que nunca viram número (informativas): vão direto para a nota sem marcar "sem regra".
const INFORMATIVAS = [/^Durability/i, /^Hardness/i, /^Requires? /i, /^Required /i, /^Possible to combine/i, /^Not combinable/i,
  /^Can be restored/i, /^Uncollectable/i, /^Reduce level limit/i, /^Available Option Exchange/i, /^Balance \d/i, /^\d+ Pocket/i,
  /^Refine \+/i, /^Damage \d/i, /^Cannot equip/i];

/**
 * Mapeia linhas. Cada linha: string ou { texto, cor?, grupo? }. Prefixos "[Medium][0 grade]", "[Chi Kung]",
 * "[Addition]", "[Set]", "[High End]" indicam opção/bônus condicional → sempre nota (como nos pacotes da v4).
 * Retorna { ef, efOpcoes, usadas:[{texto, ef}], nota:[texto], semRegra:[texto] }.
 * `efOpcoes` = opções "[X][N grade]" mapeadas pelas mesmas regras (só para o dedupe da convenção C3; nunca entra no ef).
 */
export function mapearLinhas(linhas, opcoes = {}) {
  const ef = {}, efOpcoes = {}, usadas = [], nota = [], semRegra = [];
  for (const l of linhas || []) {
    const texto = String(typeof l === "string" ? l : l.texto).replace(/\s+/g, " ").trim();
    if (!texto) continue;
    if (OPCAO_GRAU.test(texto)) {
      const resto = texto.replace(OPCAO_GRAU, ""), regra = REGRAS.find(r => r.re.test(resto));
      if (regra) for (const [k, v] of Object.entries(regra.fn(resto.match(regra.re), opcoes))) efOpcoes[k] = round((efOpcoes[k] || 0) + v);
      nota.push(texto); continue;
    }
    if (/^\[[^\]]+\]/.test(texto)) { nota.push(texto); continue; }
    if (INFORMATIVAS.some(r => r.test(texto))) { nota.push(texto); continue; }
    const regra = REGRAS.find(r => r.re.test(texto));
    if (!regra) { nota.push(texto); semRegra.push(texto); continue; }
    const parte = regra.fn(texto.match(regra.re), opcoes);
    for (const [k, v] of Object.entries(parte)) ef[k] = round((ef[k] || 0) + v);
    usadas.push({ texto, ef: parte });
  }
  return { ef, efOpcoes, usadas, nota, semRegra };
}
const round = v => Math.round(v * 1e6) / 1e6;

export const TIPOS_SELADO = ["Relic", "Belonging"];
export const REFINO_MAX = { arma: 18, roupa: 15 };
const ROUPAS = ["Hat", "Jacket", "Pants", "Wristbands", "Boots"];

/** Regras de domínio sobre a extração (antes de virar item). Retorna lista de problemas (vazia = ok). */
export function validarExtracao(x) {
  const p = [];
  if (!x || typeof x !== "object") return ["extração vazia"];
  if (!x.nome || String(x.nome).trim().length < 3) p.push("nome ausente/curto");
  if (!["arma", ...ROUPAS, "Deco", "Bag", "Belonging", "Relic"].includes(x.tipo)) p.push(`tipo inválido: ${x.tipo}`);
  if (x.tipo === "arma" && !x.subtipo) p.push("arma sem subtipo");
  if (x.sealed_max != null && !TIPOS_SELADO.includes(x.tipo)) p.push("sealed_max só vale para Relic/Belonging");
  if (x.refino_ref != null) {
    const max = x.tipo === "arma" ? REFINO_MAX.arma : ROUPAS.includes(x.tipo) ? REFINO_MAX.roupa : 0;
    if (!Number.isInteger(x.refino_ref) || x.refino_ref < 0 || x.refino_ref > max) p.push(`refino_ref ${x.refino_ref} fora de 0..${max} para ${x.tipo}`);
  }
  if (x.scroll_ref != null && (x.tipo !== "arma" || ![0, 1, 2].includes(x.scroll_ref))) p.push(`scroll_ref ${x.scroll_ref} inválido (só arma, 0/1/2)`);
  return p;
}
