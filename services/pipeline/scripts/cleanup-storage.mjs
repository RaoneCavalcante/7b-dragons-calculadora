// Passo "limpar" — retenção dos prints no Storage (plano Free = 1 GB). Regra no banco (public.storage_cleanup_candidates):
//   cancelado ≥ 7 dias, recusado ≥ 30 dias, publicado ≥ 90 dias (dados e miniatura já estão no git) e, se o resto
//   passar de 800 MB, os finais mais antigos primeiro. Contribuição aberta NUNCA perde print.
// Apaga pela API do Storage (DELETE /storage/v1/object/submissions) e depois marca submission_images.purged_at
// (public.mark_images_purged). A linha com o sha256 fica: o dedupe continua reconhecendo o print.
// Idempotente; roda no fim de cada execução agendada (run.mjs limpar) — ver AGENT_PROMPT.md, passo 4.1.
// Uso: node services/pipeline/scripts/cleanup-storage.mjs [--limite 500] [--simular] [--dry-run]
//   --simular: só lista o que sairia (não apaga).   --dry-run: banco simulado (fixtures), sem rede.
import path from "node:path";
import { config, lerJSON, args, PIPELINE } from "../lib/comum.mjs";
import { criarCliente, criarMock } from "../lib/supabase.mjs";

const LOTE = 100;   // a API do Storage aceita listas; lotes pequenos limitam o estrago de um erro no meio

export async function limparStorage(db, { limite = 500, simular = false } = {}) {
  const cands = await db.candidatosLimpeza(limite);
  const porMotivo = {}; for (const c of cands) porMotivo[c.reason] = (porMotivo[c.reason] || 0) + 1;
  const bytes = cands.reduce((a, c) => a + (c.bytes || 0), 0);
  if (simular || !cands.length) return { candidatos: cands.length, apagados: 0, marcados: 0, bytes, porMotivo, simulado: simular };
  let apagados = 0, marcados = 0;
  for (let i = 0; i < cands.length; i += LOTE) {
    const caminhos = cands.slice(i, i + LOTE).map(c => c.storage_path);
    await db.apagarArquivos(caminhos);          // erro aqui = para (nada é marcado sem a remoção ter dado certo)
    apagados += caminhos.length;
    marcados += Number(await db.marcarApagadas(caminhos)) || 0;   // arquivo que já não existia também conta como apagado
  }
  return { candidatos: cands.length, apagados, marcados, bytes, porMotivo, simulado: false };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = args(), cfg = config();
  const db = a["dry-run"] ? criarMock(lerJSON(path.join(PIPELINE, "fixtures/supabase-estado.json"))) : criarCliente({ cfg });
  const r = await limparStorage(db, { limite: Number(a.limite) || 500, simular: !!a.simular });
  console.log(JSON.stringify(r));
}
