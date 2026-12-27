// Roda todos os testes de unidade (sem navegador). Uso: npm test
import { spawnSync } from "node:child_process";
const T = [
  ["motor: test3 (prints do jogo, v2, catálogo)", "packages/engine/test/test3.test.mjs"],
  ["motor: test4 (regras v4, i18n, slots, selado)", "packages/engine/test/test4.test.mjs"],
  ["motor: vassourinha (limpar partes da build)", "packages/engine/test/limpar.test.mjs"],
  ["motor: runas, [Addition] e [High End]", "packages/engine/test/linhas.test.mjs"],
  ["contribuições: estados e ETA", "packages/contrib/test/fluxo.test.mjs"],
  ["dados: validação dos pacotes publicados", "packages/data/scripts/validate.mjs"],
  ["dados: equivalência com a v4 (pula sem o legado)", "packages/data/scripts/check-equality.mjs"],
  ["pipeline: prints → pacote → estados (dry-run, sem rede)", "services/pipeline/test/pipeline.test.mjs"],
];
let falhas = 0;
for (const [nome, f] of T) {
  const r = spawnSync(process.execPath, [f], { encoding: "utf8" });
  const out = (r.stdout || "") + (r.stderr || ""), n = (out.match(/^  ✔/gm) || []).length, x = (out.match(/^  ✖/gm) || []).length;
  console.log(`${r.status === 0 ? "✔" : "✖"} ${nome} — ${n} ok${x ? `, ${x} falha(s)` : ""}`);
  if (r.status !== 0) { falhas++; console.log(out.split("\n").filter(l => l.includes("✖") || /Error/.test(l)).slice(0, 20).join("\n")); }
}
console.log(falhas ? `\n${falhas} SUÍTE(S) COM FALHA` : "\nTODOS OS TESTES PASSARAM"); process.exit(falhas ? 1 : 0);
