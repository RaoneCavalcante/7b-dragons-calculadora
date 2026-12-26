// Git + GitHub CLI para abrir/atualizar o PR de dados. Em --dry-run só registra os comandos (nada sai da máquina).
// Token: GH_TOKEN de um GitHub App/fine-grained PAT com acesso SÓ a este repositório: contents:write + pull_requests:write
// (sem admin, sem workflows:write, sem secrets). A branch main deve ter proteção: PR obrigatório + CI verde.
import { spawnSync } from "node:child_process";

export function criarGit({ raiz, dryRun = false, base = "main" } = {}) {
  const comandos = [];
  const run = (cmd, argv, { aceitaFalha = false, entrada } = {}) => {
    comandos.push([cmd, ...argv].map(s => (/\s/.test(s) ? JSON.stringify(s) : s)).join(" "));
    if (dryRun) return { ok: true, out: "" };
    const r = spawnSync(cmd, argv, { cwd: raiz, encoding: "utf8", input: entrada });
    if (r.status !== 0 && !aceitaFalha) throw new Error(`${cmd} ${argv.join(" ")} falhou: ${(r.stderr || r.stdout).slice(0, 400)}`);
    return { ok: r.status === 0, out: (r.stdout || "").trim() };
  };
  return {
    comandos,
    prepararBranch(nome) { run("git", ["fetch", "origin", base]); run("git", ["checkout", "-B", nome, `origin/${base}`]); },
    // Reaplicar sobre a mesma branch da janela: se a branch remota já existe, parte dela (não perde commits do PR aberto).
    retomarSeExistir(nome) { const r = run("git", ["ls-remote", "--exit-code", "--heads", "origin", nome], { aceitaFalha: true }); if (dryRun) return false; if (r.ok) run("git", ["checkout", "-B", nome, `origin/${nome}`]); return r.ok; },
    temMudancas(caminhos) { if (dryRun) return true; return run("git", ["status", "--porcelain", "--", ...caminhos]).out.length > 0; },
    descartar(caminhos) { run("git", ["checkout", "--", ...caminhos], { aceitaFalha: true }); run("git", ["clean", "-fd", "--", ...caminhos], { aceitaFalha: true }); },
    commitar(msg, caminhos) { run("git", ["add", "--", ...caminhos]); run("git", ["-c", "user.name=calc9d-pipeline[bot]", "-c", "user.email=pipeline@users.noreply.github.com", "commit", "-m", msg]); },
    push(nome) { run("git", ["push", "--force-with-lease", "-u", "origin", nome]); },
    abrirOuAtualizarPR({ branch, titulo, corpo, rotulos = [] }) {
      const atual = run("gh", ["pr", "view", branch, "--json", "url", "-q", ".url"], { aceitaFalha: true });
      if (atual.ok && atual.out) { run("gh", ["pr", "edit", branch, "--title", titulo, "--body-file", "-"], { entrada: corpo }); return atual.out; }
      const r = run("gh", ["pr", "create", "--base", base, "--head", branch, "--title", titulo, "--body-file", "-", ...rotulos.flatMap(l => ["--label", l])], { entrada: corpo });
      return dryRun ? "https://github.com/DONO/REPO/pull/DRY-RUN" : r.out.split("\n").pop();
    },
    autoMerge(url) { run("gh", ["pr", "merge", url, "--auto", "--squash"]); },
  };
}
