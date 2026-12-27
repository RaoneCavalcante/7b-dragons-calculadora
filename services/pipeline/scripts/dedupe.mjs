// Passo 3 — conciliação com o catálogo: novo, duplicado, conflito (valores diferentes) ou melhoria (só miniatura).
// Critérios: (1) sha256 da imagem já visto em outra contribuição; (2) nome normalizado (+ tipo) no catálogo publicado;
// (3) mesmo nome com efeitos diferentes = CONFLITO → vai para revisão humana, nunca sobrescreve sozinho.
// Uso: node services/pipeline/scripts/dedupe.mjs <extracao.json> [--dados packages/data]
import path from "node:path";
import { carregarPacotes } from "../../../packages/data/lib/load-node.mjs";
import { normalizarNome, efIguais, efDiferencas, lerJSON, args, RAIZ } from "../lib/comum.mjs";

/** Índice do catálogo: nome normalizado → [{ id, nome, tipo, pacote, ef, refino_ref, scroll_ref, thumb }]. */
export async function indiceCatalogo(dirDados = path.join(RAIZ, "packages/data")) {
  const pacotes = await carregarPacotes({ dir: dirDados }), porNome = new Map(), porId = new Map(), sets = {};
  for (const { id: pacote, pacote: p } of pacotes) {
    Object.assign(sets, p.sets || {});
    for (const it of p.itens || []) {
      if (it._mesclar) { const alvo = porId.get(it.id); if (alvo) Object.assign(alvo, { ...it, pacote: alvo.pacote }); continue; }
      const reg = { ...it, pacote }; porId.set(it.id, reg);
      const n = normalizarNome(it.nome); if (!porNome.has(n)) porNome.set(n, []); porNome.get(n).push(reg);
    }
  }
  return { porNome, porId, sets, pacotes: pacotes.map(p => p.id) };
}

/**
 * Classifica um item já montado (lib/item.mjs) contra o índice.
 * `efAlternativos`: outras formas aceitas da mesma leitura (convenção C3: [efCompleto] = ef + opções [grau] + scroll).
 * Retorna { acao: "novo"|"duplicado"|"conflito"|"melhoria_thumb", existente?, diferencas?, convencao? }.
 */
export function classificar(item, indice, { temThumb = false, efAlternativos = [] } = {}) {
  const cands = (indice.porNome.get(normalizarNome(item.nome)) || []).filter(c => c.tipo === item.tipo);
  if (!cands.length) {
    if (indice.porId.has(item.id)) return { acao: "conflito", existente: resumoItem(indice.porId.get(item.id)), diferencas: [{ chave: "id", lido: item.id, catalogo: "já usado por outro nome" }] };
    return { acao: "novo" };
  }
  // Compara no mesmo nível de referência de refino/scroll; nível diferente também é conflito (precisa de revisão).
  // Cada alternativa é um ef (rótulo "opcoes+scroll") ou [rótulo, ef].
  const formas = [["canonica", item.ef], ...efAlternativos.filter(Boolean).map(a => Array.isArray(a) ? a : ["opcoes+scroll", a]).filter(a => a[1])];
  for (const c of cands) {
    const mesmoNivel = (c.refino_ref ?? null) === (item.refino_ref ?? null) && (c.scroll_ref ?? null) === (item.scroll_ref ?? null);
    const forma = mesmoNivel && formas.find(([, ef]) => efIguais(ef, c.ef));
    if (forma) return { ...(temThumb && !c.thumb ? { acao: "melhoria_thumb" } : { acao: "duplicado" }), existente: resumoItem(c), convencao: forma[0] };
  }
  // Conflito: mostra as diferenças da forma mais próxima do catálogo (menos chaves diferentes).
  const c = cands[0], dif = formas.map(([, ef]) => efDiferencas(ef, c.ef)).sort((a, b) => a.length - b.length)[0];
  if ((c.refino_ref ?? null) !== (item.refino_ref ?? null)) dif.unshift({ chave: "refino_ref", lido: item.refino_ref ?? null, catalogo: c.refino_ref ?? null });
  if ((c.scroll_ref ?? null) !== (item.scroll_ref ?? null)) dif.unshift({ chave: "scroll_ref", lido: item.scroll_ref ?? null, catalogo: c.scroll_ref ?? null });
  return { acao: "conflito", existente: resumoItem(c), diferencas: dif };
}
const resumoItem = c => ({ id: c.id, nome: c.nome, tipo: c.tipo, pacote: c.pacote, thumb: c.thumb || null });

/** Imagens já enviadas antes (mesmo sha256 em OUTRA contribuição) → { sha: contribuicao_id }. */
export async function imagensRepetidas(db, contrib) {
  const shas = contrib.imagens.map(i => i.sha256);
  const vistos = await db.hashesConhecidos(shas);
  return Object.fromEntries(vistos.filter(v => v.contribuicao_id !== contrib.id).map(v => [v.sha256, v.contribuicao_id]));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args(), { montarItem } = await import("../lib/item.mjs");
  const ext = lerJSON(a._[0]), ind = await indiceCatalogo(a.dados ? path.resolve(a.dados) : undefined);
  for (const x of ext.itens || []) { const { item } = montarItem(x, { contribuicaoId: ext.contribuicao_id, catalogoSets: ind.sets }); console.log(item.nome, "→", JSON.stringify(classificar(item, ind, { temThumb: !!x.icone }))); }
}
