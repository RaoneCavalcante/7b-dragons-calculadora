// Passo 4 — grava a mudança de dados: pacote do mês packages/data/packs/comunidade-AAAA-MM/ (items.json, sets.json),
// miniaturas em packages/data/thumbs/, entrada no manifest.json, versão de dados (minor = item novo, patch = só miniatura)
// e entrada no CHANGELOG.md marcada com a execução. IDEMPOTENTE: reaplicar as mesmas mudanças não altera nenhum byte.
// Uso: node services/pipeline/scripts/build-pack-change.mjs <mudancas.json> [--dados packages/data] [--run 2026-12-25-21Z]
//   mudancas.json = [{ "tipo":"novo", "item":{...}, "set":{...}|null, "setId":"...", "thumbArquivo":"caminho.webp" }, ...]
import fs from "node:fs"; import path from "node:path";
import { lerJSON, gravarJSON, config, args, RAIZ, sha256 } from "../lib/comum.mjs";

const iguais = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export function idPacote(agora, cfg = config()) {
  const ym = new Date(agora).toISOString().slice(0, 7);
  return { id: cfg.pacote.prefixoId + ym, global: cfg.pacote.prefixoGlobal + ym.replace("-", "_"), ym };
}

/**
 * mudancas: [{ tipo:"novo"|"melhoria_thumb", item, set?, setId?, thumb?:{buf,nome}, contribuicaoId }]
 * Retorna { alterado, pacote, versao, arquivos:[relativos a dirDados], tipoVersao, conflitos:[] }.
 */
export function aplicarMudancas({ dirDados = path.join(RAIZ, "packages/data"), mudancas, agora = new Date(), runId, cfg = config() }) {
  const { id, global, ym } = idPacote(agora, cfg), dia = new Date(agora).toISOString().slice(0, 10);
  const dirPack = path.join(dirDados, "packs", id), fMeta = path.join(dirPack, "pack.json");
  const fItens = path.join(dirPack, "items.json"), fSets = path.join(dirPack, "sets.json");
  const itens = fs.existsSync(fItens) ? lerJSON(fItens) : [], sets = fs.existsSync(fSets) ? lerJSON(fSets) : {};
  const antesItens = structuredClone(itens), antesSets = structuredClone(sets), arquivos = new Set(), conflitos = [];
  let novos = 0, melhorias = 0;

  const gravarThumb = t => {
    if (!t) return null; const f = path.join(dirDados, t.nome);
    if (!fs.existsSync(f)) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t.buf); arquivos.add(t.nome); }
    else if (sha256(fs.readFileSync(f)).slice(0, 16) !== path.basename(t.nome, ".webp")) conflitos.push({ arquivo: t.nome, msg: "miniatura existente com conteúdo diferente do nome" });
    return t.nome;
  };
  const upsert = (reg, contribuicaoId) => {
    const i = itens.findIndex(x => x.id === reg.id);
    if (i < 0) { itens.push(reg); return true; }
    if (iguais(itens[i], reg)) return false;
    // Mesmo id já no pacote do mês: só substitui se veio da MESMA contribuição (nova análise); senão é conflito (revisão).
    if (String(itens[i].fonte || "").includes(contribuicaoId) || (itens[i]._mesclar && reg._mesclar)) { itens[i] = reg; return true; }
    conflitos.push({ id: reg.id, msg: `id já existe no pacote ${id} vindo de outra contribuição (${itens[i].fonte})` }); return false;
  };

  for (const m of mudancas) {
    if (m.tipo === "novo") {
      const item = { ...m.item }, thumb = gravarThumb(m.thumb); if (thumb) item.thumb = thumb;
      if (m.set && m.setId) {
        if (!sets[m.setId]) sets[m.setId] = m.set;
        else if (!iguais(sets[m.setId], m.set)) conflitos.push({ id: m.setId, msg: "set já criado neste pacote com linhas diferentes — mantido o anterior" });
      }
      if (upsert(item, m.contribuicaoId)) novos++;
    } else if (m.tipo === "melhoria_thumb") {
      const thumb = gravarThumb(m.thumb); if (!thumb) continue;
      if (upsert({ id: m.existente.id, _mesclar: true, thumb, fonte: `comunidade: contribuição ${m.contribuicaoId} (miniatura)` }, m.contribuicaoId)) melhorias++;
    }
  }
  const mudouItens = !iguais(itens, antesItens), mudouSets = !iguais(sets, antesSets);
  if (!mudouItens && !mudouSets && !arquivos.size) return { alterado: false, pacote: id, versao: lerJSON(path.join(dirDados, "manifest.json")).versao_dados, arquivos: [], tipoVersao: null, conflitos };

  // pack.json + coleções
  fs.mkdirSync(dirPack, { recursive: true });
  const meta = fs.existsSync(fMeta) ? lerJSON(fMeta) : { formato: "calc9d-pacote", versao_formato: 3, id, nome: `Contribuições da comunidade (${ym.slice(5)}/${ym.slice(0, 4)})`,
    versao: "", data: "", depende: cfg.pacote.depende, descricao: "Itens enviados pela comunidade (prints) e lidos pelo pipeline dos agentes; cada registro cita a contribuição de origem." };
  meta.versao = dia.replace(/-/g, "."); meta.data = dia;
  if (Object.keys(sets).length) { gravarJSON(fSets, sets); arquivos.add(`packs/${id}/sets.json`); }
  // Cabeçalho, depois sets, depois itens (o montarPacote preserva a ordem das chaves).
  const { itens: _i, sets: _s, ...resto } = meta;
  const metaOrdenado = { ...resto, ...(Object.keys(sets).length ? { sets: { $arquivo: "sets.json" } } : {}), itens: { $arquivo: "items.json" } };
  gravarJSON(fItens, itens); gravarJSON(fMeta, metaOrdenado); arquivos.add(`packs/${id}/items.json`); arquivos.add(`packs/${id}/pack.json`);

  // manifest
  const fMan = path.join(dirDados, "manifest.json"), man = lerJSON(fMan);
  // Outras coleções que já existiam no pacote (ex.: ornaments.json cadastrado à mão) continuam no manifesto.
  const i = man.pacotes.findIndex(p => p.id === id), anterior = i >= 0 ? man.pacotes[i] : null;
  const outros = Object.entries(resto).filter(([, v]) => v && typeof v === "object" && typeof v.$arquivo === "string").map(([, v]) => `packs/${id}/${v.$arquivo}`);
  const contOutros = Object.fromEntries(Object.entries(anterior?.contagem || {}).filter(([k]) => !["itens", "sets", "mesclas"].includes(k)));
  const entrada = { id, global, versao: metaOrdenado.versao, meta: `packs/${id}/pack.json`,
    arquivos: [...(Object.keys(sets).length ? [`packs/${id}/sets.json`] : []), `packs/${id}/items.json`, ...outros],
    contagem: { itens: itens.filter(x => !x._mesclar).length, ...contOutros, ...(Object.keys(sets).length ? { sets: Object.keys(sets).length } : {}), ...(itens.some(x => x._mesclar) ? { mesclas: itens.filter(x => x._mesclar).length } : {}) } };
  if (i < 0) man.pacotes.push(entrada); else man.pacotes[i] = entrada;

  // versão + CHANGELOG (uma entrada por execução; reexecução reescreve a mesma entrada sem subir de novo)
  const fLog = path.join(dirDados, "CHANGELOG.md"), log = fs.readFileSync(fLog, "utf8"), marca = `<!-- execução ${runId} -->`;
  const tipoVersao = novos || mudouSets ? "minor" : "patch";
  const linhas = [`- Pacote ${id} ${metaOrdenado.versao}: ${novos} item(ns) novo(s)${melhorias ? `, ${melhorias} miniatura(s) para itens existentes` : ""}${mudouSets ? `, sets: ${Object.keys(sets).join(", ")}` : ""}.`,
    ...mudancas.filter(m => m.tipo === "novo").map(m => `  - ${m.item.nome} (${m.item.tipo}${m.item.subtipo ? " " + m.item.subtipo : ""}) — contribuição ${m.contribuicaoId}`),
    ...mudancas.filter(m => m.tipo === "melhoria_thumb").map(m => `  - miniatura: ${m.existente.nome} (${m.existente.id}) — contribuição ${m.contribuicaoId}`)];
  let novoLog;
  if (log.includes(marca)) {
    const pos = log.indexOf(marca), cab = log.lastIndexOf("\n## ", pos), fim = log.indexOf("\n## ", pos);
    const header = log.slice(cab, log.indexOf("\n", cab + 1));
    novoLog = log.slice(0, cab) + `${header}\n${marca}\n${linhas.join("\n")}\n` + (fim < 0 ? "" : log.slice(fim));
  } else {
    let [M, mi, p] = man.versao_dados.split(".").map(Number);
    if (tipoVersao === "minor") [mi, p] = [mi + 1, 0]; else p++;
    man.versao_dados = `${M}.${mi}.${p}`; man.data = dia;
    const k = log.indexOf("\n## "), ent = `\n## ${man.versao_dados} — ${dia}\n${marca}\n${linhas.join("\n")}\n`;
    novoLog = k < 0 ? log + ent : log.slice(0, k) + ent + log.slice(k);
  }
  fs.writeFileSync(fLog, novoLog); gravarJSON(fMan, man); arquivos.add("manifest.json"); arquivos.add("CHANGELOG.md");
  return { alterado: true, pacote: id, versao: man.versao_dados, arquivos: [...arquivos].sort(), tipoVersao, conflitos };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args(), lista = lerJSON(a._[0]);
  const mudancas = lista.map(m => ({ ...m, thumb: m.thumbArquivo ? { buf: fs.readFileSync(m.thumbArquivo), nome: `thumbs/${sha256(fs.readFileSync(m.thumbArquivo)).slice(0, 16)}.webp` } : null }));
  const r = aplicarMudancas({ dirDados: a.dados ? path.resolve(a.dados) : undefined, mudancas, agora: a.agora ? new Date(a.agora) : new Date(), runId: a.run || "manual" });
  console.log(JSON.stringify(r, null, 1));
}
