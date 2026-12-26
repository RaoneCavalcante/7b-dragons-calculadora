// Porta única: divide template4.html (CSS + marcação) e app4.js (interface) da v4 em arquivos de apps/web/src.
// A interface continua um único script clássico (bloco { ... }) montado por scripts/build.mjs na mesma ordem,
// então o comportamento é o mesmo — a divisão é só de código-fonte. Confere: concatenação = original, e cada parte compila.
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm";
const SRC = process.argv[2] || "/home/claude/calc9d/src/v3";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "../..");
const W = path.join(ROOT, "apps/web");

// ---------- app4.js ----------
const linhas = fs.readFileSync(path.join(SRC, "app4.js"), "utf8").split("\n");
if (linhas[1] !== "{" || linhas.at(-2) !== "}" ) throw new Error("app4.js mudou de forma (esperado bloco { ... })");
const PARTES = [   // [primeira linha (1-based), arquivo]
  [3, "01-estado.js"], [69, "02-constantes.js"], [115, "03-janela.js"], [182, "04-paineis.js"], [244, "05-painel-chi.js"],
  [494, "06-painel-yy-equip.js"], [541, "07-cartao-equipado.js"], [592, "08-selado.js"], [673, "09-cartao-item.js"],
  [780, "10-bags.js"], [875, "11-tooltip.js"], [936, "12-modais.js"], [1050, "13-cadastro-print.js"], [1204, "14-envio-pacotes-menu.js"],
  [1346, "15-render.js"], [1379, "16-eventos-clique.js"], [1451, "17-arrastar.js"], [1510, "18-eventos-globais-init.js"],
];
const fim = linhas.length - 2; // linha do "}" final (1-based) = length-1; conteúdo vai até length-2
const dir = path.join(W, "src/ui"); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
let junto = [];
PARTES.forEach(([ini, nome], i) => {
  const ate = i + 1 < PARTES.length ? PARTES[i + 1][0] - 1 : fim;
  const corpo = linhas.slice(ini - 1, ate);
  new vm.Script("{\n" + corpo.join("\n") + "\n}", { filename: nome });   // só compila
  fs.writeFileSync(path.join(dir, nome), corpo.join("\n") + "\n"); junto.push(...corpo);
});
fs.writeFileSync(path.join(dir, "ORDEM.json"), JSON.stringify({ cabecalho: linhas[0], partes: PARTES.map(p => p[1]) }, null, 1) + "\n");
const orig = linhas.slice(2, fim).join("\n");
if (junto.join("\n") !== orig) throw new Error("concatenação das partes ≠ app4.js");

// ---------- template4.html ----------
const html = fs.readFileSync(path.join(SRC, "template4.html"), "utf8");
const css = []; let i = 0;
const marc = html.replace(/<style>\n?([\s\S]*?)<\/style>\n?/g, (m, c) => { css.push(c); return ""; });
const NOMES = ["01-tema-base", "02-cabecalho", "03-janela-personagem", "04-bags", "05-layout-responsivo", "06-modais", "07-selado", "08-cartao-item"];
if (css.length !== NOMES.length) throw new Error("nº de blocos <style> mudou: " + css.length);
const sd = path.join(W, "src/styles"); fs.rmSync(sd, { recursive: true, force: true }); fs.mkdirSync(sd, { recursive: true });
css.forEach((c, k) => fs.writeFileSync(path.join(sd, NOMES[k] + ".css"), c));
fs.writeFileSync(path.join(sd, "ORDEM.json"), JSON.stringify(NOMES.map(n => n + ".css"), null, 1) + "\n");
// logo em arquivo
let logo = null;
let idx = marc.replace(/<img class="logo" src="data:image\/webp;base64,([A-Za-z0-9+/=]+)"/, (m, b) => { logo = Buffer.from(b, "base64"); return '<img class="logo" src="assets/logo.webp"'; });
fs.mkdirSync(path.join(W, "public/assets"), { recursive: true });
if (logo) fs.writeFileSync(path.join(W, "public/assets/logo.webp"), logo);
idx = idx.replace("<script>\n/*CODE*/\n</script>\n", "<!--SCRIPTS-->\n")
         .replace('<link rel="stylesheet" href="https://fonts.googleapis.com', '<!--HEAD-->\n<link rel="stylesheet" href="https://fonts.googleapis.com');
fs.writeFileSync(path.join(W, "src/index.html"), idx);
console.log(`ok: ${PARTES.length} partes de interface, ${css.length} folhas de estilo, logo ${logo ? logo.length + " B" : "—"}`);
