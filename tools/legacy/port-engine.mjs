// Porta única (dez/2026): copia catalog.js / engine3.js / i18n4.js da v3 para ES modules.
// Mudanças: (1) linha `if (typeof module...)` removida; (2) `export`; (3) engine importa o catálogo;
// (4) catálogo aceita miniatura por arquivo do pacote de dados (thumbs/<hash>.webp) além de data URL.
// Uso: node tools/legacy/port-engine.mjs [/caminho/src/v3]
import fs from "node:fs"; import path from "node:path";
const SRC = process.argv[2] || "/home/claude/calc9d/src/v3";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const rd = f => fs.readFileSync(path.join(SRC, f), "utf8");
const semModule = s => s.replace(/^\s*if \(typeof module.*$\n?/m, "");
const troca = (s, a, b) => { if (!s.includes(a)) throw new Error("trecho não encontrado: " + a.slice(0, 60)); return s.replace(a, b); };

let cat = semModule(rd("catalog.js"));
cat = troca(cat, `  const RE_THUMB = /^data:image\\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;`,
`  const RE_THUMB = /^data:image\\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
  // Miniatura publicada no pacote de dados do site: arquivo com hash (packages/data/thumbs/<hash>.webp), caminho relativo.
  // Só caminhos relativos "…/thumbs/<hex>.<ext>": nada de link externo (privacidade) nem caracteres que escapem do atributo src.
  const RE_THUMB_ARQ = /^(?:[a-z0-9_-]+\\/)*thumbs\\/[a-f0-9]{8,64}\\.(png|jpe?g|webp|gif)$/;`);
cat = troca(cat, `if (typeof t !== "string" || !RE_THUMB.test(t)) E(c,`, `if (typeof t !== "string" || !(RE_THUMB.test(t) || RE_THUMB_ARQ.test(t))) E(c,`);
cat = cat.replace("// Sem dependências. Expõe o objeto global `Catalogo` (no Node: module.exports).", "// Sem dependências. ES module: `import Catalogo from \"@calc9d/engine/catalog\"` (no navegador também vira o global `Catalogo`).");
cat += "\nexport { Catalogo };\nexport default Catalogo;\n";

let eng = semModule(rd("engine3.js"));
eng = troca(eng, "const Motor3 = (() => {", "import Catalogo from \"./catalog.js\";\nconst Motor3 = (() => {");
eng += "\nexport { Motor3 };\nexport default Motor3;\n";

let i18 = semModule(rd("i18n4.js"));
i18 = troca(i18, `const D = typeof I18N !== "undefined" ? I18N : require("./i18n4_dict.js");`, `const D = I18N;`);
i18 = troca(i18, "const I18n = (() => {", `import en from "../locales/en.json" with { type: "json" };
import pt from "../locales/pt.json" with { type: "json" };
import es from "../locales/es.json" with { type: "json" };
import vi from "../locales/vi.json" with { type: "json" };
const I18N = { en, pt, es, vi };
const I18n = (() => {`);
i18 = i18.replace("// Usa I18N/K de i18n4_dict.js. Expõe o objeto global `I18n` (no Node: module.exports).", "// Dicionários em ../locales/<lang>.json (gerados de i18n4_dict.js, ver scripts/). ES module; no navegador vira o global `I18n`.");
i18 += "\nexport { I18n };\nexport default I18n;\n";

fs.writeFileSync(path.join(ROOT, "packages/engine/src/catalog.js"), cat);
fs.writeFileSync(path.join(ROOT, "packages/engine/src/engine.js"), eng);
fs.writeFileSync(path.join(ROOT, "packages/i18n/src/i18n.js"), i18);
fs.copyFileSync(path.join(SRC, "API.md"), path.join(ROOT, "packages/engine/API.md"));
console.log("ok: catalog.js, engine.js, i18n.js, API.md");
