// Converte o dicionário legado (i18n4_dict.js, K(chave, en, pt, es, vi)) em locales/<lang>.json, sem perda.
// Uso: node packages/i18n/scripts/convert-dict.mjs [/caminho/src/v3/i18n4_dict.js]
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm";
const SRC = process.argv[2] || "/home/claude/calc9d/src/v3/i18n4_dict.js";
const OUT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../locales");
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(SRC, "utf8").replace(/^\s*if \(typeof module.*$/m, "") + "\n;this.__D = I18N;", ctx);
const D = ctx.__D;
for (const l of Object.keys(D)) fs.writeFileSync(path.join(OUT, l + ".json"), JSON.stringify(D[l], null, 1) + "\n");
// conferência: relê os JSON e compara com o original (mesmas chaves, mesma ordem, mesmos textos)
const igual = Object.keys(D).every(l => JSON.stringify(JSON.parse(fs.readFileSync(path.join(OUT, l + ".json"), "utf8"))) === JSON.stringify(D[l]));
console.log(Object.keys(D).map(l => `${l}: ${Object.keys(D[l]).length} chaves`).join(" · "), igual ? "— idêntico ao original ✔" : "— DIFERENTE ✖");
process.exit(igual ? 0 : 1);
