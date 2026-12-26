// Utilitários do pipeline: caminhos, configuração, normalização de nomes, hash, ids determinísticos, log de auditoria.
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";

export const PIPELINE = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
export const RAIZ = path.resolve(PIPELINE, "../..");
export const lerJSON = f => JSON.parse(fs.readFileSync(f, "utf8"));
export const gravarJSON = (f, o, ind = 1) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o, null, ind) + "\n"); };
export const config = () => lerJSON(path.join(PIPELINE, "config.json"));

export const sha256 = buf => crypto.createHash("sha256").update(buf).digest("hex");

/** Nome normalizado para comparar: minúsculas, sem acento, colchetes/parênteses/pontuação uniformizados. */
export function normalizarNome(s) {
  return String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[’`´]/g, "'").replace(/\[(\d{4})\]/g, "$1").replace(/[\[\]{}()]/g, " ")
    .replace(/\s*,\s*/g, ",").replace(/[^a-z0-9',+]+/g, " ").replace(/\s+/g, " ").trim();
}

/** id estável a partir do nome (mesmo nome → mesmo id; reexecutar não duplica). */
export function idDoItem(nome, prefixo = "cm_") {
  const base = normalizarNome(nome).replace(/'/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
  return prefixo + (base.slice(0, 60) || sha256(String(nome)).slice(0, 12));
}

/** Execução identificada pela janela agendada (AAAA-MM-DD-hhZ): duas execuções na mesma janela = mesma branch/PR. */
export function idExecucao(agora = new Date(), horas = [9, 21]) {
  const t = new Date(agora), h = [...horas].sort((a, b) => a - b).filter(x => x <= t.getUTCHours()).pop();
  const d = h === undefined ? new Date(+t - 86400e3) : t, hh = h === undefined ? Math.max(...horas) : h;
  return `${d.toISOString().slice(0, 10)}-${String(hh).padStart(2, "0")}Z`;
}

/** Igualdade de efeitos (mesmas chaves e valores, tolerância numérica). */
export function efIguais(a = {}, b = {}) {
  const ka = Object.keys(a).filter(k => a[k] !== 0).sort(), kb = Object.keys(b).filter(k => b[k] !== 0).sort();
  return ka.length === kb.length && ka.every((k, i) => k === kb[i] && Math.abs(a[k] - b[k]) < 1e-6);
}
export function efDiferencas(lido = {}, catalogo = {}) {
  const ks = [...new Set([...Object.keys(lido), ...Object.keys(catalogo)])].sort();
  return ks.filter(k => Math.abs((lido[k] || 0) - (catalogo[k] || 0)) > 1e-6).map(k => ({ chave: k, lido: lido[k] ?? null, catalogo: catalogo[k] ?? null }));
}

/** Log de auditoria em JSON Lines (um arquivo por execução em services/pipeline/execucoes/). */
export function criarAuditoria(arquivo) {
  const linhas = [];
  return {
    linhas,
    registrar(evento, dados = {}) {
      const l = { em: new Date().toISOString(), evento, ...dados }; linhas.push(l);
      if (arquivo) { fs.mkdirSync(path.dirname(arquivo), { recursive: true }); fs.appendFileSync(arquivo, JSON.stringify(l) + "\n"); }
      return l;
    },
  };
}

export function args(argv = process.argv.slice(2)) {
  const o = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) { const [k, v] = a.slice(2).split("="); o[k] = v !== undefined ? v : (argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true); }
    else o._.push(a);
  }
  return o;
}
