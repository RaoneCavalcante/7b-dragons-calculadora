// Carrega o catálogo publicado (packages/data) no Node: manifest.json → pacotes no formato calc9d-pacote.
// opções.thumbs: "caminho" (padrão, como no site: "thumbs/<hash>.webp") ou "dataurl" (como os pacotes JS antigos).
import fs from "node:fs"; import path from "node:path";
import { montarPacote, mapearThumbs } from "./assemble.js";

export const DADOS = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const lerJSON = f => JSON.parse(fs.readFileSync(f, "utf8"));
const MIME = { webp:"webp", png:"png", jpeg:"jpeg", jpg:"jpg", gif:"gif" };

export function thumbParaDataURL(rel, dir = DADOS) {
  const ext = rel.split(".").pop();
  return `data:image/${MIME[ext]};base64,` + fs.readFileSync(path.join(dir, rel)).toString("base64");
}

export function lerManifesto(dir = DADOS) { return lerJSON(path.join(dir, "manifest.json")); }

/** [{ id, global, pacote }] na ordem do manifest. */
export async function carregarPacotes({ dir = DADOS, thumbs = "caminho" } = {}) {
  const man = lerManifesto(dir), out = [];
  for (const e of man.pacotes) {
    const base = path.join(dir, path.dirname(e.meta));
    const p = await montarPacote(lerJSON(path.join(dir, e.meta)), rel => lerJSON(path.join(base, rel)));
    if (thumbs === "dataurl") mapearThumbs(p, t => thumbParaDataURL(t, dir));
    out.push({ id: e.id, global: e.global, pacote: p });
  }
  return out;
}

/** Atalho: objeto { PACOTE_BASE, PACOTE_PESQUISA, ... } (nomes globais usados pela interface). */
export async function pacotesPorGlobal(op) {
  return Object.fromEntries((await carregarPacotes(op)).map(x => [x.global, x.pacote]));
}
