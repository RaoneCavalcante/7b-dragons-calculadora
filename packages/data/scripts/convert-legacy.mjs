// Converte os pacotes JS da v4 (src/v3/*.js, miniaturas em base64) no layout de dados do site, sem perda:
//   packages/data/manifest.json · packs/<id>/pack.json + <coleção>.json · thumbs/<sha256-16>.<ext>
// A calibração pessoal do pacote base vai só para os testes (packages/engine/test/fixtures/calibracao.json).
// Uso: node packages/data/scripts/convert-legacy.mjs [/caminho/src/v3] [--versao 1.0.0]
import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
import { lerLegado, ORDEM, LEGADO_PADRAO } from "./legacy.mjs";
import { ARQUIVOS, COM_THUMB } from "../lib/assemble.js";
import { DADOS } from "../lib/load-node.mjs";

const args = process.argv.slice(2);
const SRC = args.find(a => !a.startsWith("--") && args[args.indexOf(a) - 1] !== "--versao") || LEGADO_PADRAO;
const VERSAO = args.includes("--versao") ? args[args.indexOf("--versao") + 1] : "1.0.0";
const L = lerLegado(SRC);
const w = (rel, obj) => { const f = path.join(DADOS, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(obj, null, 1) + "\n"); };

fs.rmSync(path.join(DADOS, "packs"), { recursive: true, force: true });
fs.rmSync(path.join(DADOS, "thumbs"), { recursive: true, force: true });
fs.mkdirSync(path.join(DADOS, "thumbs"), { recursive: true });

const RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,([A-Za-z0-9+/=]+)$/;
let nThumbs = 0, bytesThumbs = 0; const vistos = new Set();
function extrairThumb(dataUrl) {
  const m = RE.exec(dataUrl); if (!m) throw new Error("thumb não reconhecida: " + dataUrl.slice(0, 40));
  const buf = Buffer.from(m[2], "base64");
  if (buf.toString("base64") !== m[2]) throw new Error("base64 não canônico (a volta não seria idêntica)");
  const rel = `thumbs/${crypto.createHash("sha256").update(buf).digest("hex").slice(0, 16)}.${m[1]}`;
  if (!vistos.has(rel)) { vistos.add(rel); fs.writeFileSync(path.join(DADOS, rel), buf); nThumbs++; bytesThumbs += buf.length; }
  return rel;
}

const manifesto = { formato: "calc9d-dados", versao_formato: 1, versao_dados: VERSAO, data: new Date().toISOString().slice(0, 10),
  origem: "convertido de src/v3 (pacotes JS da v4) por packages/data/scripts/convert-legacy.mjs", pacotes: [] };
for (const [glob] of ORDEM) {
  const p = L[glob], dir = `packs/${p.id}`, meta = {}, arquivos = [];
  for (const [k, v] of Object.entries(p)) {
    if (ARQUIVOS[k] && v !== undefined) {
      const val = COM_THUMB.includes(k) && Array.isArray(v) ? v.map(x => x && typeof x.thumb === "string" && x.thumb.startsWith("data:") ? { ...x, thumb: extrairThumb(x.thumb) } : x) : v;
      w(`${dir}/${ARQUIVOS[k]}`, val); meta[k] = { $arquivo: ARQUIVOS[k] }; arquivos.push(`${dir}/${ARQUIVOS[k]}`);
    } else meta[k] = v;
  }
  w(`${dir}/pack.json`, meta);
  manifesto.pacotes.push({ id: p.id, global: glob, versao: p.versao, meta: `${dir}/pack.json`, arquivos,
    contagem: Object.fromEntries(Object.keys(ARQUIVOS).filter(k => Array.isArray(p[k])).map(k => [k, p[k].length]).concat(p.sets ? [["sets", Object.keys(p.sets).length]] : [])) });
}
w("manifest.json", manifesto);
const fx = path.resolve(DADOS, "../engine/test/fixtures/calibracao.json");
fs.mkdirSync(path.dirname(fx), { recursive: true });
fs.writeFileSync(fx, JSON.stringify({ nome_original: "Base — medições do personagem de referência", calibracao: L.CALIBRACAO }, null, 1) + "\n");
console.log(`ok: ${manifesto.pacotes.length} pacotes, ${nThumbs} miniaturas (${Math.round(bytesThumbs / 1024)} KB), versão de dados ${VERSAO}`);
