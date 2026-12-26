// Passo 1 — busca contribuições em "recebido", reivindica cada uma (→ "em_analise") e baixa os prints para a pasta de trabalho.
// Uso: node services/pipeline/scripts/fetch-pending.mjs --trabalho <dir> [--limite 40] [--dry-run]
// Saída: <trabalho>/entrada/<id>/contribuicao.json + <n>.<ext> (sha256 de cada imagem). Imagem fora dos limites é marcada.
import fs from "node:fs"; import path from "node:path";
import { config, sha256, gravarJSON, args, PIPELINE, lerJSON } from "../lib/comum.mjs";
import { criarCliente, criarMock } from "../lib/supabase.mjs";
import { LIMITES_ENVIO } from "../../../packages/contrib/src/fluxo.js";

const EXT = { png: [0x89, 0x50, 0x4e, 0x47], jpeg: [0xff, 0xd8, 0xff], webp: [0x52, 0x49, 0x46, 0x46] };
export function tipoImagem(buf) {
  for (const [t, sig] of Object.entries(EXT)) if (sig.every((b, i) => buf[i] === b)) return t === "webp" && buf.slice(8, 12).toString() !== "WEBP" ? null : t;
  return null;
}

export async function buscarPendentes(db, { trabalho, limite, agora = new Date(), runId = "local", execucaoDb = null, cfg = config() } = {}) {
  const lim = Math.min(limite || cfg.sla.capacidade, cfg.sla.capacidade), saida = [];
  const MAX_IMG = LIMITES_ENVIO.imagensPorEnvio, MAX_BYTES = LIMITES_ENVIO.bytesImagem;
  for (const c of await db.listarPendentes(lim)) {
    const tomada = await db.transitar(c.id, "recebido", { estado: "em_analise", ...(execucaoDb ? { execucao_db: execucaoDb } : {}) });
    if (!tomada) continue;                                       // outra execução pegou antes: ignora (idempotente)
        const dir = path.join(trabalho, "entrada", c.id), imagens = [], problemas = []; let shaDivergente = false;
    fs.mkdirSync(dir, { recursive: true });
    const lista = (c.imagens || []).slice().sort((a, b) => String(a.caminho_storage).localeCompare(String(b.caminho_storage)));
    if (lista.length > MAX_IMG) problemas.push(`mais de ${MAX_IMG} imagens (só as primeiras foram lidas)`);
    for (const [n, im] of lista.slice(0, MAX_IMG).entries()) {
      const buf = await db.baixarImagem(im.caminho_storage), tipo = tipoImagem(buf), hash = sha256(buf);
      if (!tipo) { problemas.push(`imagem ${n + 1}: formato não suportado`); continue; }
      if (buf.length > MAX_BYTES) { problemas.push(`imagem ${n + 1}: maior que ${MAX_BYTES} bytes`); continue; }
      // O cliente declara sha256/dimensões; o pipeline confere os bytes reais (README do backend, seção 2).
      if (im.sha256 && im.sha256 !== hash) { problemas.push(`imagem ${n + 1}: sha256 diferente do declarado no envio`); shaDivergente = true; }
      const arquivo = `${n + 1}.${tipo === "jpeg" ? "jpg" : tipo}`;
      fs.writeFileSync(path.join(dir, arquivo), buf);
      imagens.push({ arquivo, sha256: hash, bytes: buf.length, caminho_storage: im.caminho_storage });
    }
    const reg = { id: c.id, criado_em: c.criado_em, observacao: c.observacao, nome_sugerido: c.nome_sugerido, imagens, problemas, shaDivergente, tentativas: (await db.falhasAnteriores(c.id)) + 1 };
    gravarJSON(path.join(dir, "contribuicao.json"), reg); saida.push(reg);
  }
  return saida;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args(), cfg = config();
  const db = a["dry-run"] ? criarMock(lerJSON(path.join(PIPELINE, "fixtures/supabase-estado.json")), { dirImagens: path.join(PIPELINE, "fixtures/imagens") }) : criarCliente({ cfg });
  const r = await buscarPendentes(db, { trabalho: a.trabalho || path.join(PIPELINE, ".trabalho"), limite: Number(a.limite) || undefined, cfg });
  console.log(`${r.length} contribuição(ões) reivindicada(s):`, r.map(x => `${x.id} (${x.imagens.length} img${x.problemas.length ? ", " + x.problemas.join("; ") : ""})`).join(", ") || "nenhuma");
}
