// Lê os pacotes JS antigos (src/v3/*.js) como a v4 fazia, sem executar nada além das definições de dados.
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm";
export const LEGADO_PADRAO = "/home/claude/calc9d/src/v3";
// Ordem = ordem de carga da interface (PACOTE_BASE + PACOTES_FIXOS de app4.js).
export const ORDEM = [
  ["PACOTE_BASE", "data3.js"], ["PACOTE_PESQUISA", "pesquisa3.js"], ["PACOTE_MINIATURAS", "miniaturas.js"],
  ["PACOTE_HIST_A", "historico.js"], ["PACOTE_HIST_B", "historico.js"], ["PACOTE_NOVOS_DEZ2026", "novos_dez2026.js"],
  ["PACOTE_ORN_EXTRA", "orn_extra.js"], ["PACOTE_ENKU", "enku_itens.js"],
];
export function lerLegado(dir = LEGADO_PADRAO) {
  const ctx = {}; vm.createContext(ctx);
  const vistos = new Set();
  for (const [, f] of ORDEM) { if (vistos.has(f)) continue; vistos.add(f);
    let src = fs.readFileSync(path.join(dir, f), "utf8").replace(/^\s*if \(typeof module.*$/mg, "");
    if (f === "data3.js") src = src.replace(/module\.exports\s*=\s*/, "var PACOTE_BASE = ");
    vm.runInContext(src + "\n;", ctx, { filename: f });
  }
  const out = {};
  for (const [g] of ORDEM) out[g] = JSON.parse(JSON.stringify(vm.runInContext(g, ctx)));
  // Igual ao build4.py: o pacote publicado não leva a calibração pessoal e ganha o nome público.
  const B = out.PACOTE_BASE; out.CALIBRACAO = B.calibracao; delete B.calibracao; B.nome = "Base — itens e regras medidos no jogo";
  return out;
}
