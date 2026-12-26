// Passo 5 — portões de qualidade da mudança: validador do motor (dados:validar), suíte completa (npm test) e,
// com --visual, build + smoke do checador visual (qa/run.sh --rapido). Qualquer falha = a execução não abre PR.
// Uso: node services/pipeline/scripts/validate.mjs [--raiz <checkout>] [--rapido] [--visual]
//   --rapido: só o validador de dados (usado no --dry-run, sobre uma cópia de packages/)
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
import { args, RAIZ } from "../lib/comum.mjs";

function etapa(nome, cmd, argv, cwd, timeoutMin = 15) {
  // CALC9D_PIPELINE_ANINHADO: a suíte do pipeline não roda o próprio dry-run de novo dentro do portão (evita recursão).
  const t0 = Date.now(), r = spawnSync(cmd, argv, { cwd, encoding: "utf8", timeout: timeoutMin * 60e3, env: { ...process.env, CI: "1", CALC9D_PIPELINE_ANINHADO: "1" } });
  const saida = ((r.stdout || "") + (r.stderr || "")).trim();
  return { nome, ok: r.status === 0, ms: Date.now() - t0, resumo: saida.split("\n").filter(l => /✖|DADOS VÁLIDOS|PROBLEMA|TODOS OS TESTES|FALHA|QA:|Error/.test(l)).slice(-12).join("\n") || saida.split("\n").slice(-5).join("\n") };
}

export function validar({ raiz = RAIZ, rapido = false, visual = false } = {}) {
  const etapas = [etapa("dados:validar (validador do motor + manifest + miniaturas + CHANGELOG)", process.execPath, ["packages/data/scripts/validate.mjs"], raiz)];
  if (!rapido && etapas[0].ok) etapas.push(etapa("npm test (motor, contribuições, dados, pipeline)", process.execPath, ["scripts/test.mjs"], raiz));
  if (visual && etapas.every(e => e.ok)) {
    etapas.push(etapa("build", "npm", ["run", "build", "--silent"], raiz));
    if (fs.existsSync(path.join(raiz, "qa/run.sh"))) etapas.push(etapa("smoke visual (qa/run.sh --rapido)", "bash", ["qa/run.sh", "--rapido"], raiz, 25));
  }
  return { ok: etapas.every(e => e.ok), etapas };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args(), r = validar({ raiz: a.raiz ? path.resolve(a.raiz) : RAIZ, rapido: !!a.rapido, visual: !!a.visual });
  for (const e of r.etapas) console.log(`${e.ok ? "✔" : "✖"} ${e.nome} (${(e.ms / 1000).toFixed(1)} s)\n${e.resumo.replace(/^/gm, "    ")}`);
  process.exit(r.ok ? 0 : 1);
}
