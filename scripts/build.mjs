// Build do site estático: apps/web + packages/* → dist/
//   dist/index.html · config.js · sw.js · manifest.webmanifest · .nojekyll
//   dist/assets/{app.css, core.js (motor+catálogo+idiomas+contrib), boot.js (carga dos dados), app.js (interface), logo/ícones}
//   dist/data/{manifest.json, packs/<id>/*.json (minificados), thumbs/*, snapshot.js (retrato p/ file:// e falhas)}
// Uso: node scripts/build.mjs [--dev]   (--dev = sem minificar o núcleo)
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto"; import zlib from "node:zlib";
import * as esbuild from "esbuild";
import { montarPacote } from "../packages/data/lib/assemble.js";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const WEB = path.join(ROOT, "apps/web"), DADOS = path.join(ROOT, "packages/data"), DIST = path.join(ROOT, "dist");
const DEV = process.argv.includes("--dev");
const rd = f => fs.readFileSync(f, "utf8");
const wr = (rel, s) => { const f = path.join(DIST, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); return f; };
const sha = s => crypto.createHash("sha256").update(s).digest("hex");
const CAMPOS_FORA = new Set(["nota", "fonte", "icone_url", "tooltip_url"]);

fs.rmSync(DIST, { recursive: true, force: true }); fs.mkdirSync(DIST, { recursive: true });

// 1) Núcleo e boot (ES modules → IIFE)
const bundle = async (entry, out) => (await esbuild.build({ entryPoints: [path.join(WEB, entry)], bundle: true, format: "iife", target: ["es2022"],
  minify: !DEV, write: false, charset: "utf8", legalComments: "none" })).outputFiles[0].text;
const core = await bundle("src/boot/core-entry.js"), boot = await bundle("src/boot/boot.js");
// supabase-js empacotado à parte (carregado sob demanda pelo cliente de contribuições, nunca por CDN)
const supa = (await esbuild.build({ entryPoints: [path.join(WEB, "src/contrib/supabase-entry.js")], bundle: true, format: "iife", target: ["es2022"],
  minify: true, write: false, charset: "utf8", legalComments: "none", nodePaths: [path.join(ROOT, "node_modules")] })).outputFiles[0].text;

// 2) Interface: script clássico, partes concatenadas na ordem dentro do bloco { } (igual ao app4.js; sem minificar,
//    porque ela depende de semântica de script clássico — funções do bloco visíveis no escopo global).
const ord = JSON.parse(rd(path.join(WEB, "src/ui/ORDEM.json")));
const appSrc = ord.cabecalho + "\n{\n" + ord.partes.map(p => rd(path.join(WEB, "src/ui", p))).join("") + "}\n";
// Só espaços e comentários (sem renomear nada): o escopo global do script clássico continua igual.
const app = DEV ? appSrc : (await esbuild.transform(appSrc, { loader: "js", minifyWhitespace: true, charset: "utf8", legalComments: "none" })).code;

// 3) CSS na ordem original
const cssSrc = JSON.parse(rd(path.join(WEB, "src/styles/ORDEM.json"))).map(f => rd(path.join(WEB, "src/styles", f))).join("\n");
const css = DEV ? cssSrc : (await esbuild.transform(cssSrc, { loader: "css", minify: true, charset: "utf8" })).code;

// 4) Dados: pacotes minificados com hash por pacote; miniaturas copiadas; retrato embutido
const man = JSON.parse(rd(path.join(DADOS, "manifest.json")));
const retrato = [];
for (const e of man.pacotes) {
  const dirRel = path.dirname(e.meta), meta = JSON.parse(rd(path.join(DADOS, e.meta)));
  const arquivos = {}; let h = crypto.createHash("sha256");
  for (const rel of [path.basename(e.meta), ...e.arquivos.map(a => path.basename(a))]) {
    const min = JSON.stringify(JSON.parse(rd(path.join(DADOS, dirRel, rel)))); arquivos[rel] = min; h.update(rel + "\0" + min);
    wr(`data/${dirRel}/${rel}`, min);
  }
  e.hash = h.digest("hex").slice(0, 12);
  retrato.push({ id: e.id, global: e.global, pacote: await montarPacote(meta, rel => JSON.parse(arquivos[rel])) });
}
fs.cpSync(path.join(DADOS, "thumbs"), path.join(DIST, "data/thumbs"), { recursive: true });
// Dados que a página carrega: um arquivo só (bundle.json), sem os campos que nenhuma tela usa (nota, fonte, links).
// Os data/packs/* completos continuam publicados para o pipeline, o modo de pacotes locais e auditoria.
const enxuto = o => Array.isArray(o) ? o.map(enxuto) : o && typeof o === "object"
  ? Object.fromEntries(Object.entries(o).filter(([k]) => !CAMPOS_FORA.has(k)).map(([k, v]) => [k, enxuto(v)])) : o;
const pacotesEnxutos = retrato.map(x => ({ ...x, pacote: enxuto(x.pacote) }));
const bundleTxt = JSON.stringify({ pacotes: pacotesEnxutos });
man.bundle = "bundle.json?v=" + sha(bundleTxt).slice(0, 12);
wr("data/bundle.json", bundleTxt);
const manTxt = JSON.stringify(man);
const BUILD = sha(core + boot + app + css + manTxt).slice(0, 10);
wr("data/manifest.json", manTxt);
wr("data/snapshot.js", "window.__CALC9D_SNAPSHOT=" + JSON.stringify({ manifesto: man, pacotes: pacotesEnxutos }) + ";\n");

wr("assets/core.js", core); wr("assets/boot.js", boot); wr("assets/supabase.js", supa); wr("assets/app.js", app); wr("assets/app.css", css);

// 5) Arquivos públicos + config (variáveis de ambiente públicas) + index.html
fs.cpSync(path.join(WEB, "public"), DIST, { recursive: true });
const env = (k, d = "") => (process.env[k] || d).replace(/["\\<>]/g, "");
// Guarda: a chave do site precisa ser a PÚBLICA (publishable/anon). Uma secret/service_role aqui iria para config.js,
// visível a qualquer visitante, e furaria todo o RLS — o build se recusa.
{ const k = env("CALC9D_SUPABASE_ANON_KEY"); let role = "";
  try { role = JSON.parse(Buffer.from((k.split(".")[1] || "").replace(/-/g, "+").replace(/_/g, "/"), "base64").toString()).role || ""; } catch {}
  if (/^sb_secret_/i.test(k) || role === "service_role") { console.error("✖ CALC9D_SUPABASE_ANON_KEY é uma chave SECRETA (service_role/sb_secret). Use a publishable/anon."); process.exit(1); } }
wr("config.js", rd(path.join(WEB, "public/config.js")).replace("__BUILD__", BUILD)
  .replace("__SUPABASE_URL__", env("CALC9D_SUPABASE_URL")).replace("__SUPABASE_ANON_KEY__", env("CALC9D_SUPABASE_ANON_KEY")));
wr("sw.js", rd(path.join(WEB, "public/sw.js")).replace("__BUILD__", BUILD));
wr(".nojekyll", "");
const v = "?v=" + BUILD;
const html = rd(path.join(WEB, "src/index.html"))
  .replace("<!--HEAD-->", `<meta name="theme-color" content="#FF5A1F">\n<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="assets/logo.webp" type="image/webp">\n<link rel="apple-touch-icon" href="assets/icon-192.png">\n<link rel="stylesheet" href="assets/app.css${v}">`)
  .replace("<!--SCRIPTS-->", `<script src="config.js${v}"></script>\n<script src="assets/core.js${v}"></script>\n<script src="assets/boot.js${v}"></script>`);
wr("index.html", html);

// 6) Relatório de tamanhos
const tam = f => fs.statSync(path.join(DIST, f)).size, gz = f => zlib.gzipSync(fs.readFileSync(path.join(DIST, f)), { level: 9 }).length;
const inicial = ["index.html", "config.js", "assets/app.css", "assets/core.js", "assets/boot.js", "assets/app.js", "data/manifest.json", "data/bundle.json"];
const soma = (fn, l) => l.reduce((a, f) => a + fn(f), 0);
const thumbs = fs.readdirSync(path.join(DIST, "data/thumbs"));
const rel = { build: BUILD, versao_dados: man.versao_dados, inicial: { arquivos: inicial.length, bytes: soma(tam, inicial), gzip: soma(gz, inicial) },
  miniaturas: { arquivos: thumbs.length, bytes: soma(f => tam("data/thumbs/" + f), thumbs) }, retrato: { bytes: tam("data/snapshot.js"), gzip: gz("data/snapshot.js") },
  partes: Object.fromEntries(["index.html", "assets/app.css", "assets/core.js", "assets/boot.js", "assets/app.js"].map(f => [f, [tam(f), gz(f)]])) };
wr("build-info.json", JSON.stringify(rel, null, 1));
console.log(`dist/ pronto · build ${BUILD} · dados ${man.versao_dados}`);
console.log(`carga inicial: ${rel.inicial.arquivos} arquivos, ${(rel.inicial.bytes / 1024).toFixed(0)} KB (${(rel.inicial.gzip / 1024).toFixed(0)} KB gzip) · miniaturas sob demanda: ${thumbs.length} arquivos, ${(rel.miniaturas.bytes / 1024).toFixed(0)} KB`);
