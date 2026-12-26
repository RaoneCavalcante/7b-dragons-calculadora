// Fluxo de contribuições (prints enviados pela comunidade): estados, transições e regra de previsão (ETA).
// Puro e sem dependências: usado pela interface (mostrar a previsão), pelo pipeline dos agentes (recalcular a cada execução)
// e pelo backend (validar transições). Datas sempre em UTC (Date / ISO 8601).
//
// Decisão (integração): o moderador APROVA (aguardando_revisao → aprovado); quem marca "publicado" é SÓ o passo de
// pós-deploy do pipeline (services/pipeline/scripts/post-deploy.mjs), depois de conferir que o item está nos dados que
// acabaram de ir ao ar. Assim "publicado" nunca aparece para um item que ainda não está na calculadora.
// "cancelado": o próprio autor desiste enquanto ainda está em "recebido".
export const ESTADOS = ["recebido", "em_analise", "aguardando_revisao", "aprovado", "publicado", "recusado", "cancelado"];
export const FINAIS = ["publicado", "recusado", "cancelado"];
export const ABERTOS = ESTADOS.filter(e => !FINAIS.includes(e));
// Quem pode mover: pipeline (agente + pós-deploy), moderador (humano), usuário (só cancelar). "recusado" exige motivo.
export const TRANSICOES = {
  recebido: ["em_analise", "recusado", "cancelado"],
  em_analise: ["aguardando_revisao", "recusado", "recebido"],     // volta a "recebido" se a execução falhar
  aguardando_revisao: ["aprovado", "publicado", "recusado", "em_analise"],   // moderador pode pedir nova análise
  aprovado: ["publicado", "recusado", "em_analise"],               // publicado só pelo pós-deploy
  publicado: [],
  recusado: [],
  cancelado: [],
};
// Quem pode fazer cada transição. Espelhado 1:1 em private.status_transitions (services/supabase) — teste de paridade.
// admin = moderador. O pipeline pode publicar direto de aguardando_revisao porque o MERGE do PR no GitHub já é a
// aprovação humana (branch protegida); de qualquer forma ele só publica o que está nos dados que foram ao ar.
export const QUEM_PODE = {
  pipeline: {
    recebido: ["em_analise", "recusado"],
    em_analise: ["aguardando_revisao", "recusado", "recebido"],
    aguardando_revisao: ["publicado", "recusado", "em_analise"],
    aprovado: ["publicado"],
  },
  moderador: {
    recebido: ["recusado"],
    em_analise: ["recusado"],
    aguardando_revisao: ["aprovado", "recusado", "em_analise"],
    aprovado: ["recusado", "em_analise"],
  },
  usuario: { recebido: ["cancelado"] },
};
export const MOTIVOS_RECUSA = ["duplicado", "ilegivel", "nao_e_item", "dados_conflitantes", "imagem_impropria", "outro"];
export const TIPOS_ENVIO = ["item", "set", "ornament", "epithet", "pet", "correction"];
// Limites de envio conferidos no cliente E no servidor (valores padrão de public.app_settings).
export const LIMITES_ENVIO = {
  imagensPorEnvio: 5,
  bytesImagem: 2 * 1024 * 1024,
  tipos: ["image/png", "image/jpeg", "image/webp"],
  enviosPor24h: 20,
  imagensPor24h: 30,          // por usuário, conferido na policy do Storage (abuso do 1 GB do plano Free)
  bytesPacote: 3 * 1024 * 1024,
};
// Retenção dos prints no Storage (plano Free = 1 GB). Espelho das colunas retention_* / storage_budget_bytes de
// public.app_settings; quem apaga é o passo "limpar" do pipeline (services/pipeline/scripts/cleanup-storage.mjs).
// Os metadados (sha256) ficam para sempre: o dedupe continua funcionando depois que o arquivo some.
export const RETENCAO_PADRAO = {
  canceladoDias: 7,
  recusadoDias: 30,
  publicadoDias: 90,
  orcamentoBytes: 800 * 1024 * 1024,   // acima disto apaga os finais mais antigos primeiro (nunca os abertos)
};

/** `ator` opcional ("pipeline" | "moderador" | "usuario"); sem ele vale só a tabela TRANSICOES (compatível). */
export function podeTransitar(de, para, { motivo, ator } = {}) {
  if (!TRANSICOES[de]?.includes(para)) return { ok: false, msg: `transição inválida: ${de} → ${para}` };
  if (ator && !QUEM_PODE[ator]?.[de]?.includes(para)) return { ok: false, msg: `${ator} não pode mover ${de} → ${para}` };
  if (para === "recusado" && !motivo) return { ok: false, msg: "recusa precisa de motivo" };
  return { ok: true };
}

// Configuração padrão do SLA (o pipeline grava a efetiva em services/pipeline/config).
export const SLA_PADRAO = {
  execucoesUTC: Array.from({ length: 24 }, (_, h) => h), // pipeline roda de hora em hora (sai na hora quando a fila está vazia)
  capacidade: 40,            // contribuições analisadas por execução
  revisaoHoras: 12,          // janela do moderador após a análise
  publicacaoHoras: 1,        // build + deploy depois da aprovação
};

/** Próxima execução do pipeline estritamente depois de `agora`. */
export function proximaExecucao(agora, sla = SLA_PADRAO) {
  const t = new Date(agora), hs = [...sla.execucoesUTC].sort((a, b) => a - b);
  for (let d = 0; d < 3; d++) for (const h of hs) {
    const c = new Date(Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate() + d, h));
    if (c > t) return c;
  }
  throw new Error("SLA sem horários de execução");
}

/**
 * Previsão de quando a contribuição estará na ferramenta.
 * ETA = execução em que ela será analisada (pela posição na fila e capacidade por execução) + janela de revisão + publicação.
 * `posicao` começa em 1. Em "aguardando_revisao"/"aprovado" conta só a janela restante a partir de `analisadoEm`.
 * Estados finais não têm ETA (null).
 */
export function estimarETA({ estado = "recebido", agora = new Date(), posicao = 1, analisadoEm = null, sla = SLA_PADRAO } = {}) {
  const H = 3600e3;
  if (FINAIS.includes(estado)) return null;
  if (estado === "aguardando_revisao" || estado === "aprovado") {
    const base = analisadoEm ? new Date(analisadoEm) : new Date(agora);
    return new Date(Math.max(+new Date(agora), +base + sla.revisaoHoras * H) + sla.publicacaoHoras * H);
  }
  // recebido / em_analise: quantas execuções até chegar a vez
  let exec = estado === "em_analise" ? new Date(agora) : proximaExecucao(agora, sla);
  const voltas = Math.max(0, Math.ceil(Math.max(1, posicao) / sla.capacidade) - 1);
  for (let i = 0; i < voltas; i++) exec = proximaExecucao(exec, sla);
  return new Date(+exec + (sla.revisaoHoras + sla.publicacaoHoras) * H);
}
