// Montagem de pacotes a partir do layout de dados (isomórfico: Node e navegador, sem dependências).
// Layout: packs/<id>/pack.json guarda o cabeçalho do pacote; cada coleção grande fica em um arquivo próprio e,
// no pack.json, aparece no mesmo lugar como { "$arquivo": "items.json" }. Assim a ordem das chaves é preservada.
// Miniaturas: "thumbs/<sha256-16>.<ext>" (relativo à raiz dos dados).

export const ARQUIVOS = {
  itens: "items.json", sets: "sets.json", ornamentos: "ornaments.json", epithets: "epithets.json",
  pets: "pets.json", pet_comuns: "pet-commons.json", band: "band.json", classes: "classes.json", refino: "refine.json",
};
// Coleções (listas) cujos registros podem ter "thumb".
export const COM_THUMB = ["itens", "ornamentos", "epithets", "pets", "pet_comuns", "band"];

export const ehRefArquivo = v => !!v && typeof v === "object" && !Array.isArray(v) && typeof v.$arquivo === "string" && Object.keys(v).length === 1;

/** Lista de arquivos (relativos à pasta do pacote) referenciados por um pack.json. */
export const arquivosDoPacote = meta => Object.values(meta).filter(ehRefArquivo).map(v => v.$arquivo);

/**
 * Monta o pacote completo. `ler(caminhoRelativoAoPacote)` devolve (ou promete) o JSON do arquivo.
 * Retorna uma Promise do objeto do pacote no formato calc9d-pacote (o mesmo que o motor recebe).
 */
export async function montarPacote(meta, ler) {
  const out = {};
  const pend = Object.entries(meta).map(async ([k, v]) => [k, ehRefArquivo(v) ? await ler(v.$arquivo) : v]);
  for (const [k, v] of await Promise.all(pend)) out[k] = v;   // Promise.all mantém a ordem original das chaves
  return out;
}

/** Troca cada thumb por fn(thumb) (ex.: prefixar a URL base, ou voltar para data URL). Altera e devolve o pacote. */
export function mapearThumbs(pacote, fn) {
  for (const k of COM_THUMB) for (const x of pacote[k] || []) if (typeof x.thumb === "string" && x.thumb) x.thumb = fn(x.thumb, x, k);
  return pacote;
}
