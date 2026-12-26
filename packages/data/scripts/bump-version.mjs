// Sobe a versão de dados (manifest.json) e abre a entrada no CHANGELOG.md.
// Uso: node packages/data/scripts/bump-version.mjs <major|minor|patch> "resumo da mudança"
import fs from "node:fs"; import path from "node:path"; import { DADOS } from "../lib/load-node.mjs";
const [tipo, ...msg] = process.argv.slice(2);
if (!["major", "minor", "patch"].includes(tipo) || !msg.length) { console.error('uso: bump-version.mjs <major|minor|patch> "resumo"'); process.exit(2); }
const fm = path.join(DADOS, "manifest.json"), man = JSON.parse(fs.readFileSync(fm, "utf8"));
let [M, m, p] = man.versao_dados.split(".").map(Number);
if (tipo === "major") [M, m, p] = [M + 1, 0, 0]; else if (tipo === "minor") [m, p] = [m + 1, 0]; else p++;
man.versao_dados = `${M}.${m}.${p}`; man.data = new Date().toISOString().slice(0, 10);
fs.writeFileSync(fm, JSON.stringify(man, null, 1) + "\n");
const fc = path.join(DADOS, "CHANGELOG.md"), log = fs.readFileSync(fc, "utf8"), i = log.indexOf("\n## ");
const ent = `\n## ${man.versao_dados} — ${man.data}\n- ${msg.join(" ")}\n`;
fs.writeFileSync(fc, i < 0 ? log + ent : log.slice(0, i) + ent + log.slice(i));
console.log("versão de dados →", man.versao_dados);
