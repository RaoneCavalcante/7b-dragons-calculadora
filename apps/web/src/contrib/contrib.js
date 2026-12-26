// Cliente de contribuições, exposto como global `Calc9dContrib` (core.js). A interface está em src/ui/19-contribuir.js.
// Regras do cliente: nenhum segredo aqui (só URL e chave pública "anon" do Supabase, protegidas por RLS);
// limites conferidos antes do upload; o servidor confere de novo. Sem Supabase configurado, roda o modo demonstração (mock).
import { estimarETA, proximaExecucao, podeTransitar, ESTADOS, FINAIS, MOTIVOS_RECUSA, SLA_PADRAO, QUEM_PODE, LIMITES_ENVIO } from "../../../../packages/contrib/src/fluxo.js";
import { obterApi, configurado, ErroContrib, TIPOS_ENVIO, CONTRATO, traduzErro, extrair, _usarModo } from "./api.js";
import { sha256Hex, reduzir, miniatura } from "./imagens.js";

// Limites = LIMITES_ENVIO do fluxo.js (os mesmos do servidor: public.app_settings) + o lado máximo da redução no cliente.
export const LIMITES = { imagens: LIMITES_ENVIO.imagensPorEnvio, imagensEnvio: LIMITES_ENVIO.imagensPorEnvio, ladoMax: 1600, bytesImagem: LIMITES_ENVIO.bytesImagem,
  tipos: LIMITES_ENVIO.tipos, bytesPacote: LIMITES_ENVIO.bytesPacote, enviosPor24h: LIMITES_ENVIO.enviosPor24h };

/** Confere imagens + pacote antes de enviar. Retorna { ok, erros[] }. */
export function conferir({ imagens = [], pacote = null } = {}) {
  const erros = [];
  if (!imagens.length && !pacote) erros.push("nada para enviar");
  if (imagens.length > LIMITES.imagens) erros.push(`no máximo ${LIMITES.imagens} imagens por envio`);
  for (const f of imagens) {
    if (!LIMITES.tipos.includes(f.type)) erros.push(`${f.name || "imagem"}: tipo ${f.type || "?"} não aceito`);
    if (f.size > LIMITES.bytesImagem) erros.push(`${f.name || "imagem"}: maior que 2 MiB`);
  }
  if (pacote && JSON.stringify(pacote).length > LIMITES.bytesPacote) erros.push("pacote maior que 3 MB");
  return { ok: !erros.length, erros };
}

/** Envia uma contribuição pelo adaptador ativo (mock ou Supabase). `imagens` = [{ blob, sha256, w, h, bytes, mini }]. */
export async function enviar(dados, progresso) {
  const c = conferir({ imagens: (dados.imagens || []).map(i => i.blob) });
  if (!c.ok) throw new ErroContrib("invalido", c.erros.join("; "));
  return obterApi().enviar(dados, progresso);
}

export const api = () => obterApi();
export { configurado, ErroContrib, TIPOS_ENVIO, CONTRATO, traduzErro, extrair, _usarModo, sha256Hex, reduzir, miniatura };
export { estimarETA, proximaExecucao, podeTransitar, ESTADOS, FINAIS, MOTIVOS_RECUSA, SLA_PADRAO, QUEM_PODE, LIMITES_ENVIO };
