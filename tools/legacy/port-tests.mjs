// Porta única: copia test3.js / test4.js da v4 para packages/engine/test/*.test.mjs com a ponte de require (shim.mjs).
// O corpo dos testes não muda (prova de que as mesmas verificações passam no código modular).
import fs from "node:fs"; import path from "node:path";
const SRC = process.argv[2] || "/home/claude/calc9d/src/v3";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const CAB = f => `// Portado de src/v3/${f} (v4) por tools/legacy/port-tests.mjs — corpo original; require resolvido por ./shim.mjs.\nimport { criarRequire, DIR_API } from "./shim.mjs";\nconst require = criarRequire(); const __dirname = DIR_API;\n`;
for (const f of ["test3.js", "test4.js"]) {
  const body = fs.readFileSync(path.join(SRC, f), "utf8");
  fs.writeFileSync(path.join(ROOT, "packages/engine/test", f.replace(".js", ".test.mjs")), CAB(f) + body);
}
console.log("ok");
