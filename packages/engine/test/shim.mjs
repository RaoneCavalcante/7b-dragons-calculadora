// Ponte para os testes da v4 (escritos com require de src/v3): cada require devolve o módulo equivalente do monorepo.
// Os corpos de test3/test4 ficam iguais aos originais; só os nomes de arquivo são resolvidos aqui.
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
import Catalogo from "../src/catalog.js";
import Motor3 from "../src/engine.js";
import I18n from "../../i18n/src/i18n.js";
import { pacotesPorGlobal } from "../../data/lib/load-node.mjs";

const AQUI = path.dirname(new URL(import.meta.url).pathname);
const nodeRequire = createRequire(import.meta.url);
// Miniaturas como no site (caminho). CALC9D_THUMBS=dataurl volta às data URLs da v4.
const P = await pacotesPorGlobal({ thumbs: process.env.CALC9D_THUMBS === "dataurl" ? "dataurl" : "caminho" });
const fx = JSON.parse(fs.readFileSync(path.join(AQUI, "fixtures/calibracao.json"), "utf8"));
// data3.js da v4 = pacote base publicado + calibração pessoal (a v4 só tirava a calibração no build).
const DATA3 = { ...P.PACOTE_BASE, nome: fx.nome_original, calibracao: fx.calibracao };
const MAPA = {
  "catalog.js": Catalogo, "engine3.js": Motor3, "i18n4.js": I18n, "data3.js": DATA3,
  "pesquisa3.js": P.PACOTE_PESQUISA, "novos_dez2026.js": P.PACOTE_NOVOS_DEZ2026, "miniaturas.js": P.PACOTE_MINIATURAS,
  "historico.js": { PACOTE_HIST_A: P.PACOTE_HIST_A, PACOTE_HIST_B: P.PACOTE_HIST_B }, "orn_extra.js": P.PACOTE_ORN_EXTRA, "enku_itens.js": P.PACOTE_ENKU,
  "../data.js": nodeRequire("./legacy/data-v2.cjs"), "../engine.js": nodeRequire("./legacy/engine-v2.cjs"),
};
export function criarRequire() {
  return n => (n in MAPA ? MAPA[n] : MAPA[n.split("/").pop()]) ?? nodeRequire(n);
}
// API.md (exemplo de pacote validado em test3) mora em packages/engine/.
export const DIR_API = path.resolve(AQUI, "..");
