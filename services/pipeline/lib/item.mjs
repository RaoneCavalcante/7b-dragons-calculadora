// Extração (o que o agente de visão transcreveu do print) → registro de item/set no formato calc9d-pacote.
import { mapearLinhas, validarExtracao, TIPOS_SELADO, SCROLL_WD } from "./mapeamento.mjs";
import { idDoItem, normalizarNome } from "./comum.mjs";

const ORN = { arma: "arma", Hat: "roupa", Jacket: "roupa", Pants: "roupa", Wristbands: "roupa", Boots: "roupa", Deco: "deco" };
const CAT_SET = { arma: "arma", Hat: "roupa", Jacket: "roupa", Pants: "roupa", Wristbands: "roupa", Boots: "roupa", Deco: "deco", Bag: "bag", Belonging: "belonging", Relic: "relic" };

/** Procura um set existente pelo nome normalizado. */
export function acharSet(catalogoSets, nome) {
  const n = normalizarNome(nome);
  for (const [id, s] of Object.entries(catalogoSets || {})) if (normalizarNome(s.nome) === n) return id;
  return null;
}

/**
 * Monta { item, set?, setId?, problemas, semRegra, efCompleto }. `efCompleto` (convenção C3 de mapeamento.mjs) = ef +
 * opções [grau] + bônus de WD do scroll; null quando não difere do ef ou quando o bônus do scroll não é conhecido. `catalogoSets` = sets já publicados (para reaproveitar o id).
 * Linhas do bloco de set: uma linha = um registro em `linhas` (a ordem em que acendem).
 */
export function montarItem(x, { contribuicaoId, catalogoSets = {}, prefixo = "cm_", origem = "jogo" } = {}) {
  const problemas = validarExtracao(x);
  const m = mapearLinhas([...(x.linhas || []), ...(x.linhas_base || [])], { origem });
  const item = { id: idDoItem(x.nome, prefixo), nome: String(x.nome).trim(), tipo: x.tipo };
  if (x.tipo === "arma") item.subtipo = x.subtipo;
  if (x.classes?.length) item.classes = x.classes;
  if (x.par) item.par = x.par;
  if (x.tipo === "arma" || ORN[x.tipo] === "roupa") item.refino_ref = Number.isInteger(x.refino_ref) ? x.refino_ref : null;
  if (x.tipo === "arma") item.scroll_ref = Number.isInteger(x.scroll_ref) ? x.scroll_ref : null;
  if (ORN[x.tipo]) item.orn = ORN[x.tipo];
  if (x.dano?.min != null) { item.dano_min = x.dano.min; item.dano_max = x.dano.max; }
  item.ef = m.ef;
  if (TIPOS_SELADO.includes(x.tipo) && x.sealed_max != null) item.sealed_max = x.sealed_max;
  let set = null, setId = null, semRegraSet = [];
  if (x.set?.nome) {
    setId = acharSet(catalogoSets, x.set.nome);
    if (!setId) {
      const linhas = [], nota = [];
      for (const l of x.linhas_set || []) { const r = mapearLinhas([l], { origem }); if (Object.keys(r.ef).length) linhas.push(r.ef); else { nota.push(String(l)); semRegraSet.push(...r.semRegra); } }
      const membros = x.set.membros || [];
      const ativacao = x.set.ativacao || (membros.length && linhas.length ? { [membros.length]: linhas.length } : null);
      setId = idDoItem(x.set.nome, prefixo + "set_");
      set = { nome: x.set.nome, categoria: CAT_SET[x.tipo] || "roupa", ativacao: ativacao || { 1: linhas.length }, linhas,
        nota: [x.set.ativacao ? "Ativação lida do print." : "Ativação NÃO aparece no print: assumida só com o conjunto completo (revisar).",
          membros.length ? `Membros: ${membros.join(", ")}.` : "", nota.length ? `Linhas sem chave: ${nota.join(" | ")}.` : ""].filter(Boolean).join(" ") };
      if (!linhas.length) problemas.push("set novo sem nenhuma linha reconhecida");
    }
    item.set = setId;
  }
  const notaPartes = [`Contribuição da comunidade ${contribuicaoId}.`];
  if (m.usadas.length) notaPartes.push("Lido: " + m.usadas.map(u => `${u.texto} → ${Object.entries(u.ef).map(([k, v]) => `${k} ${v}`).join(" + ")}`).join("; ") + ".");
  if (m.nota.length) notaPartes.push("Sem chave (só nota): " + m.nota.join(" | ") + ".");
  if (x.obs) notaPartes.push(String(x.obs));
  item.nota = notaPartes.join(" ");
  item.fonte = `comunidade: contribuição ${contribuicaoId}${x.imagem ? ` (${x.imagem})` : ""}`;
  if (!Object.keys(m.ef).length) problemas.push("nenhuma linha virou efeito");
  let efCompleto = null;
  const wdScroll = x.tipo === "arma" ? SCROLL_WD[Number.isInteger(x.scroll_ref) ? x.scroll_ref : 0] : 0;
  if (wdScroll !== null && wdScroll !== undefined && (Object.keys(m.efOpcoes).length || wdScroll)) {
    efCompleto = { ...m.ef };
    for (const [k, v] of Object.entries(m.efOpcoes)) efCompleto[k] = Math.round(((efCompleto[k] || 0) + v) * 1e6) / 1e6;
    if (wdScroll) efCompleto.WD = Math.round(((efCompleto.WD || 0) + wdScroll) * 1e6) / 1e6;
  }
  // C4: forma "com scroll" (C2 + WD do scroll, sem as runas). É como a arma do pacote base fica desde que as
  //  Option Switch Runes passaram a ser da build de cada jogador (26/12/2026).
  const efScroll = wdScroll ? { ...m.ef, WD: Math.round(((m.ef.WD || 0) + wdScroll) * 1e6) / 1e6 } : null;
  return { item, set, setId, problemas, semRegra: [...m.semRegra, ...semRegraSet], efCompleto, efScroll };
}
