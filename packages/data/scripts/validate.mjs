// Valida o catálogo publicado (packages/data) com o validador do motor — é o portão de qualquer atualização de dados
// (PR do pipeline dos agentes ou edição manual). Confere também: manifest coerente, arquivos e miniaturas existentes,
// ids únicos por coleção entre pacotes (a não ser com _mesclar), versão de dados semântica e registrada no CHANGELOG.
// Uso: node packages/data/scripts/validate.mjs
import fs from "node:fs"; import path from "node:path";
import Catalogo from "../../engine/src/catalog.js"; import Motor3 from "../../engine/src/engine.js";
import { carregarPacotes, lerManifesto, DADOS } from "../lib/load-node.mjs";
import { arquivosDoPacote } from "../lib/assemble.js";
let falhas = 0; const ok = (c, m) => { console.log((c ? "  ✔ " : "  ✖ ") + m); if (!c) falhas++; };
const man = lerManifesto();
ok(/^\d+\.\d+\.\d+$/.test(man.versao_dados), `versão de dados semântica (${man.versao_dados})`);
const log = fs.existsSync(path.join(DADOS, "CHANGELOG.md")) ? fs.readFileSync(path.join(DADOS, "CHANGELOG.md"), "utf8") : "";
ok(log.includes(`## ${man.versao_dados}`), `CHANGELOG.md tem a entrada ## ${man.versao_dados}`);
ok(new Set(man.pacotes.map(p => p.id)).size === man.pacotes.length && new Set(man.pacotes.map(p => p.global)).size === man.pacotes.length, "ids e globais de pacote únicos");
ok(man.pacotes[0]?.id === "base", "primeiro pacote é o base");
for (const e of man.pacotes) {
  const meta = JSON.parse(fs.readFileSync(path.join(DADOS, e.meta), "utf8")), dir = path.dirname(e.meta);
  const listados = e.arquivos.map(a => path.basename(a)).sort(), ref = arquivosDoPacote(meta).sort();
  ok(JSON.stringify(listados) === JSON.stringify(ref) && ref.every(a => fs.existsSync(path.join(DADOS, dir, a))), `${e.id}: arquivos do manifest = referências do pack.json`);
  ok(meta.id === e.id && meta.versao === e.versao, `${e.id}: id/versão do manifest batem com o pack.json (${e.versao})`);
}
const P = await carregarPacotes();
for (const { id, pacote } of P) { const v = Catalogo.validarPacote(pacote, { efeitos: Motor3.EFEITOS }); ok(v.ok, `${id}: pacote válido (${v.erros.length} erros, ${v.avisos.length} avisos)`); if (!v.ok) console.log(Catalogo.formatarErros(v, 10)); }
const thumbs = P.flatMap(x => ["itens", "ornamentos", "epithets", "pets"].flatMap(k => (x.pacote[k] || []).map(i => i.thumb).filter(t => t && !t.startsWith("data:"))));
ok(thumbs.every(t => fs.existsSync(path.join(DADOS, t))), `miniaturas referenciadas existem (${thumbs.length})`);
const cat = Catalogo.criarCatalogo(P.map(x => x.pacote), { efeitos: Motor3.EFEITOS });
ok(cat.erros.length === 0, `catálogo mesclado sem erros (${cat.itens.length} itens, ${Object.keys(cat.sets).length} sets)`);
console.log(falhas ? `\n${falhas} PROBLEMA(S)` : "\nDADOS VÁLIDOS"); process.exit(falhas ? 1 : 0);
