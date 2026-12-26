// Portão extra para PRs de dados: escopo dos arquivos e higiene das miniaturas.
// - PR do bot (branch dados/comunidade-*): só pode tocar DADOS — packages/data/{packs/**, thumbs/**, manifest.json,
//   CHANGELOG.md} e services/pipeline/revisoes/*.json. Nunca código (nem packages/data/lib|scripts, que rodam no CI/build).
// - Qualquer PR: miniatura nova = .webp ≤ 200 KB em packages/data/thumbs/<16 hex>.webp; todo "thumb" dos pacotes
//   alterados precisa ser exatamente thumbs/<16 hex>.webp (nada de URL externa, data:, javascript: ou ../).
// Uso (CI): node services/pipeline/scripts/check-pr.mjs --base origin/main --branch "$GITHUB_HEAD_REF" --autor "$PR_AUTHOR"
//   (CALC9D_BOT_LOGIN = login da conta/App do bot, variável do repositório)
import { spawnSync } from "node:child_process"; import fs from "node:fs"; import path from "node:path";
import { args, RAIZ, config } from "../lib/comum.mjs";

/** `autor`/`loginBot`: PR aberto pela conta do bot vale como PR do bot mesmo com outro nome de branch. */
export function conferirEscopo(arquivos, branch, cfg = config(), { autor = "", loginBot = "" } = {}) {
  const erros = [], doBot = String(branch || "").startsWith(cfg.git.branchPrefixo) || (!!loginBot && autor === loginBot);
  const PERMITIDO = [/^packages\/data\/packs\/[\w.-]+\/[\w.-]+\.json$/, /^packages\/data\/thumbs\/[0-9a-f]{16}\.webp$/,
    /^packages\/data\/(manifest\.json|CHANGELOG\.md)$/, /^services\/pipeline\/revisoes\/[\w.-]+\.json$/];
  if (doBot) for (const f of arquivos) if (!PERMITIDO.some(r => r.test(f))) erros.push(`PR do pipeline não pode alterar ${f}`);
  for (const f of arquivos.filter(f => f.startsWith("packages/data/thumbs/"))) {
    if (!/^packages\/data\/thumbs\/[0-9a-f]{16}\.webp$/.test(f)) erros.push(`miniatura com nome/formato inválido: ${f}`);
    const abs = path.join(RAIZ, f); if (fs.existsSync(abs) && fs.statSync(abs).size > 200 * 1024) erros.push(`miniatura maior que 200 KB: ${f}`);
  }
  for (const f of arquivos.filter(f => /^packages\/data\/packs\/.+\.json$/.test(f))) {
    const abs = path.join(RAIZ, f); if (!fs.existsSync(abs)) continue;
    const txt = fs.readFileSync(abs, "utf8");
    for (const m of txt.matchAll(/"thumb"\s*:\s*"([^"]*)"/g))
      if (!/^thumbs\/[0-9a-f]{16}\.webp$/.test(m[1])) erros.push(`thumb inválido em ${f}: ${m[1].slice(0, 60)} (use thumbs/<16 hex>.webp)`);
  }
  return erros;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args(), base = a.base || "origin/main";
  const r = spawnSync("git", ["diff", "--name-only", `${base}...HEAD`], { cwd: RAIZ, encoding: "utf8" });
  if (r.status !== 0) { console.error("git diff falhou:", r.stderr); process.exit(2); }
  const arquivos = r.stdout.split("\n").filter(Boolean), erros = conferirEscopo(arquivos, a.branch || process.env.GITHUB_HEAD_REF, config(), { autor: a.autor || process.env.PR_AUTHOR || "", loginBot: process.env.CALC9D_BOT_LOGIN || "" });
  console.log(`${arquivos.length} arquivo(s) no PR`); for (const e of erros) console.log("  ✖ " + e);
  console.log(erros.length ? `\n${erros.length} PROBLEMA(S)` : "\nESCOPO OK"); process.exit(erros.length ? 1 : 0);
}
