// Testes do pipeline (sem rede): mapeamento de linhas, regras de domínio, conciliação, pacote idempotente,
// estados/ETA no banco simulado, cliente REST com fetch falso e o dry-run de ponta a ponta sobre as fixtures.
// Uso: node services/pipeline/test/pipeline.test.mjs   (também roda dentro do npm test)
import fs from "node:fs"; import path from "node:path"; import os from "node:os"; import { spawnSync } from "node:child_process";
import { mapearLinhas, validarExtracao } from "../lib/mapeamento.mjs";
import { normalizarNome, idDoItem, idExecucao, efIguais, lerJSON, PIPELINE, RAIZ, sha256 } from "../lib/comum.mjs";
import { montarItem } from "../lib/item.mjs";
import { gerarThumb } from "../lib/thumb.mjs";
import { criarMock, criarCliente } from "../lib/supabase.mjs";
import { classificar, indiceCatalogo } from "../scripts/dedupe.mjs";
import { aplicarMudancas } from "../scripts/build-pack-change.mjs";
import { aplicarResultados, recalcularFila } from "../scripts/update-status.mjs";
import { marcarPublicados, conferirNoAr } from "../scripts/post-deploy.mjs";
import { decidir, montarPayload } from "../scripts/run.mjs";
import { limparStorage } from "../scripts/cleanup-storage.mjs";
import { buscarPendentes, tipoImagem } from "../scripts/fetch-pending.mjs";
import { conferirEscopo } from "../scripts/check-pr.mjs";
import { estimarETA } from "../../../packages/contrib/src/fluxo.js";
// ETA esperado sai da mesma configuração do pipeline (services/pipeline/config.json), não de números fixos.
const CFG_SLA = lerJSON(path.join(PIPELINE, "config.json")).sla;
const SLA_T = { execucoesUTC: CFG_SLA.execucoesUTC, capacidade: CFG_SLA.capacidade, revisaoHoras: CFG_SLA.revisaoHoras, publicacaoHoras: CFG_SLA.publicacaoHoras };
const etaEsperado = o => estimarETA({ ...o, sla: SLA_T })?.toISOString();

let falhas = 0;
const ok = (c, m) => { console.log((c ? "  ✔ " : "  ✖ ") + m); if (!c) falhas++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const FX = path.join(PIPELINE, "fixtures"), estado0 = () => lerJSON(path.join(FX, "supabase-estado.json"));
const MAN0 = lerJSON(path.join(RAIZ, "packages/data/manifest.json")), PROX_MINOR = (([M, m]) => `${M}.${m + 1}.0`)(MAN0.versao_dados.split(".").map(Number));
const S = n => `5eb00000-0000-4000-8000-00000000000${n}`, EXT = n => path.join(FX, `extracoes/${S(n)}.json`);

// ---- mapeamento
{
  const m = mapearLinhas(["Critical Rate increases by 11000/10000", "60/1000 of Damage absorbed into Life", "40/1000 of Damage absorbed into Vital Energy",
    "Physical/Chi Kung Damage increases by 15000", "Physical/CK Defense increases by 12000", "Physical/Chi Kung Damage reflection 55% increase",
    "Physical/Chi Kung Damage 40% increase", "All Resistance increases by 2%", "All Resistance increases by 5000", "Attack Rate -28"]);
  ok(eq(m.ef, { Crit: 110, AbsHP: 6, AbsVE: 4, PCKDmg: 15000, PCKDef: 12000, PhysRefl: 55, CKRefl: 55, PhysDmgPct: 40, CKDmgPct: 40, ResPct: 2, Res: 5000, AR: -28 }), "X/10000 → X/100, N/1000 → N/10, pares Physical/CK, % vs absoluto");
  const s = mapearLinhas(["Critical Rate 11%"], { origem: "site" });
  ok(s.ef.Crit === 110, "Crit Rate em % do site → ×10");
  const n = mapearLinhas(["[Medium][0 grade] Critical Defense increases by 20%", "[Set] Reduce Skill Re-casting time by 2.0%", "Durability (260/260)", "Glows brighter at night by 5"]);
  ok(!Object.keys(n.ef).length && n.nota.length === 4 && eq(n.semRegra, ["Glows brighter at night by 5"]), "opções [grau]/[Set], informativas e linhas sem regra → nota (só a desconhecida marca semRegra)");
  const g = mapearLinhas(["[Medium][0 grade] Damage increases by 30% on Critical Hit", "[Highest][0 grade] Increased every Item Drop Rate by 16%", "[Chi Kung] Attack Speed increases by 5%"]);
  ok(!Object.keys(g.ef).length && eq(g.efOpcoes, { CritDmg: 30, Drop: 16 }), "opções [X][N grade] ficam fora do ef mas são mapeadas em efOpcoes (convenção C2/C3); [Chi Kung] não");
  const cd = mapearLinhas(["Reduce Skill Cooldown/Recast by 20%", "Reduce Skill Re-casting time by 10%"]);
  ok(eq(cd.ef, { Cooldown: 20, CastTime: 10 }), "C1: Cooldown/Recast → só Cooldown; Re-casting time → CastTime");
  const soma = mapearLinhas(["Critical Rate increases by 14000/10000", "Critical Rate increases by 1000/10000"]);
  ok(soma.ef.Crit === 150, "linhas repetidas somam na mesma chave (140 + 10)");
}
// ---- regras de domínio
ok(validarExtracao({ nome: "Teste Hat", tipo: "Hat", sealed_max: 2 }).some(p => /sealed_max/.test(p)), "Sealed Extension recusada fora de Relic/Belonging");
ok(validarExtracao({ nome: "Teste Relic", tipo: "Relic", sealed_max: 6 }).length === 0, "Sealed Extension aceita em Relic");
ok(validarExtracao({ nome: "Teste Hat", tipo: "Hat", refino_ref: 16 }).some(p => /0\.\.15/.test(p)), "roupa com refino > +15 recusada");
ok(validarExtracao({ nome: "Teste Spear", tipo: "arma", subtipo: "Spear", refino_ref: 18, scroll_ref: 2 }).length === 0, "arma +18 com scroll 2 aceita");
ok(validarExtracao({ nome: "Teste Spear", tipo: "arma", subtipo: "Spear", refino_ref: 19, scroll_ref: 3 }).length === 2, "arma +19 / scroll 3 recusados");
// ---- normalização / ids / janela
ok(normalizarNome("Azure Thunder Dragon's Scale Bag (M, 3)") === normalizarNome("azure thunder dragon’s scale bag (M,3)"), "nome normalizado ignora apóstrofo tipográfico, caixa e espaço após vírgula");
ok(idDoItem("[Mystic Sea] Black Iron Scale Helm (M)") === "cm_mystic_sea_black_iron_scale_helm_m", "id determinístico a partir do nome");
ok(idExecucao(new Date("2026-12-25T21:05:00Z")) === "2026-12-25-21Z" && idExecucao(new Date("2026-12-26T03:00:00Z")) === "2026-12-25-21Z" && idExecucao(new Date("2026-12-26T09:00:00Z")) === "2026-12-26-09Z", "id da execução = janela agendada (mesma janela → mesma branch)");
ok(efIguais({ Crit: 110, Res: 0 }, { Crit: 110 }) && !efIguais({ Crit: 110 }, { Crit: 111 }), "comparação de efeitos (zeros ignorados)");
ok(tipoImagem(fs.readFileSync(path.join(FX, "imagens/sub-001-helm.png"))) === "png" && tipoImagem(Buffer.from("GIF89a....")) === null, "assinatura de imagem (só PNG/JPEG/WEBP)");

ok(conferirEscopo(["packages/data/manifest.json", "services/pipeline/revisoes/2026-12-25-21Z.json"], "dados/comunidade-2026-12-25-21Z").length === 0
  && conferirEscopo(["apps/web/src/ui/01-x.js"], "dados/comunidade-2026-12-25-21Z").length === 1 && conferirEscopo(["packages/data/thumbs/x.png"], "feature/y").length === 1, "PR do bot só pode tocar dados/revisões; miniatura precisa ser <16 hex>.webp");
ok(conferirEscopo(["packages/data/scripts/validate.mjs"], "dados/comunidade-x").length === 1 && conferirEscopo(["packages/data/lib/load-node.mjs"], "dados/comunidade-x").length === 1, "PR do bot não toca código de packages/data (lib/, scripts/)");
ok(conferirEscopo([".github/workflows/ci.yml"], "outra-branch", undefined, { autor: "calc9d-bot", loginBot: "calc9d-bot" }).length === 1 && conferirEscopo([".github/workflows/ci.yml"], "outra-branch", undefined, { autor: "humano", loginBot: "calc9d-bot" }).length === 0, "PR aberto pela conta do bot é PR do bot mesmo com outro nome de branch");

// ---- conciliação contra o catálogo publicado
const indice = await indiceCatalogo();
{
  const bag = lerJSON(EXT(2)).itens[0];
  const m = montarItem(bag, { contribuicaoId: "t", catalogoSets: indice.sets });
  ok(m.setId === "red_xmas_bag" && !m.set, "set existente reaproveitado pelo nome (sem criar set novo)");
  const c = classificar(m.item, indice, { temThumb: true });
  ok(c.acao === "duplicado" && c.existente.id === "red_bag1", "bag igual ao catálogo → duplicado com link para o item (red_bag1)");
  const sp = lerJSON(EXT(4)).itens[0];
  const ms = montarItem(sp, { contribuicaoId: "t", catalogoSets: indice.sets });
  ok(eq(ms.item.ef, { WD: 180, Life: 15000, Vital: 15000, Crit: 150, CritDmg: 180, AR: -28 }) && ms.efCompleto.WD === 200 && ms.efCompleto.CritDmg === 210 && ms.efCompleto.Drop === 16, "C2: ef canônico só com linhas fixas; efCompleto = + opções [grau] + 20% WD do scroll +2");
  ok(classificar(ms.item, indice).acao === "conflito", "sem a forma completa, a Dark Soul Spear do pacote base seria conflito (era o problema)");
  const cs = classificar(ms.item, indice, { efAlternativos: [["scroll", ms.efScroll], ms.efCompleto] });
  ok(cs.acao === "duplicado" && cs.existente.id === "spear" && cs.convencao === "scroll" && ms.efScroll.WD === 200 && !("Drop" in ms.efScroll), "C4: leitura + WD do scroll bate com o base (runas ficam na build) → duplicado, sem conflito");
  const sp2 = { ...sp, linhas: sp.linhas.map(l => l.replace("Weapon Damage increased by 180%", "Weapon Damage increased by 190%")) };
  const ms2 = montarItem(sp2, { contribuicaoId: "t", catalogoSets: indice.sets }), cs2 = classificar(ms2.item, indice, { efAlternativos: [["scroll", ms2.efScroll], ms2.efCompleto] });
  ok(cs2.acao === "conflito" && cs2.diferencas.length === 1 && cs2.diferencas[0].chave === "WD" && [190, 210].includes(cs2.diferencas[0].lido), "valor realmente diferente → conflito, com as diferenças da forma mais próxima (só WD)");
  const sp1 = montarItem({ ...sp, scroll_ref: 1 }, { contribuicaoId: "t", catalogoSets: indice.sets });
  ok(sp1.efCompleto === null, "scroll +1 (bônus de WD não medido): forma completa não é inventada");
  const novo = classificar({ ...m.item, nome: "Item Que Não Existe 123", id: "cm_x" }, indice);
  ok(novo.acao === "novo", "nome inexistente → novo");
}
// ---- decisão por contribuição
{
  const contrib = { id: "x", imagens: [{ sha256: "aa" }] };
  ok(decidir({ contrib, extracao: { legivel: true, itens: [] }, repetidas: { aa: "sub-antiga" }, analises: [] }).motivo === "duplicado", "print repetido (mesmo sha256 de outra contribuição) → recusado/duplicado");
  ok(decidir({ contrib, extracao: { legivel: false, motivo: "nao_e_item" }, repetidas: {}, analises: [] }).motivo === "nao_e_item", "extração 'não é item' → recusado/nao_e_item");
  ok(decidir({ contrib, extracao: null, repetidas: {}, analises: [] }).para === "recebido", "sem extração → volta para a fila");
}

// ---- pacote idempotente + validador real numa cópia
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "calc9d-pl-test-"));
  fs.cpSync(path.join(RAIZ, "packages"), path.join(tmp, "packages"), { recursive: true, filter: s => !s.includes("node_modules") });
  const dirDados = path.join(tmp, "packages/data");
  const man = lerJSON(path.join(dirDados, "manifest.json")); man.pacotes = man.pacotes.filter(p => p.id !== "novos-dez2026"); fs.writeFileSync(path.join(dirDados, "manifest.json"), JSON.stringify(man, null, 1) + "\n");
  const x = lerJSON(EXT(1)).itens[0], ind = await indiceCatalogo(dirDados);
  const m = montarItem(x, { contribuicaoId: "sub-001", catalogoSets: ind.sets });
  const thumb = await gerarThumb(fs.readFileSync(path.join(FX, "imagens/sub-001-helm.png")), x.icone);
  const thumb2 = await gerarThumb(fs.readFileSync(path.join(FX, "imagens/sub-001-helm.png")), x.icone);
  ok(thumb && thumb.buf.length > 100 && thumb.nome === thumb2.nome && thumb.nome === `thumbs/${sha256(thumb.buf).slice(0, 16)}.webp`, `miniatura determinística (${thumb?.nome})`);
  const mud = [{ tipo: "novo", item: m.item, set: m.set, setId: m.setId, thumb, contribuicaoId: "sub-001" }], agora = new Date("2026-12-25T21:05:00Z");
  const r1 = aplicarMudancas({ dirDados, mudancas: mud, agora, runId: "T1" });
  const foto = () => Object.fromEntries(["manifest.json", "CHANGELOG.md", "packs/comunidade-2026-12/items.json", "packs/comunidade-2026-12/sets.json", "packs/comunidade-2026-12/pack.json"].map(f => [f, fs.readFileSync(path.join(dirDados, f), "utf8")]));
  const f1 = foto(), r2 = aplicarMudancas({ dirDados, mudancas: mud, agora, runId: "T1" }), f2 = foto();
  ok(r1.alterado && r1.versao === PROX_MINOR && r1.tipoVersao === "minor", `item novo → pacote comunidade-2026-12 + versão minor (${MAN0.versao_dados} → ${PROX_MINOR})`);
  ok(!r2.alterado && eq(f1, f2), "reaplicar a mesma mudança não altera nenhum byte (idempotente)");
  const fN = n => path.join(RAIZ, "packages/data/packs/novos-dez2026", n), temNovos = fs.existsSync(fN("items.json"));
  const ef0 = temNovos ? lerJSON(fN("items.json")).find(i => i.id === "dz26_sea_bis_hat")?.ef : null;
  ok(!temNovos || efIguais(m.item.ef, ef0), "efeitos lidos pelo pipeline = cadastro manual do mesmo print (dz26_sea_bis_hat)");
  const s0 = temNovos ? lerJSON(fN("sets.json")).dz26_set_sea_bis : null;
  ok(!temNovos || (eq(m.set.linhas, s0.linhas) && eq(m.set.ativacao, s0.ativacao)), "linhas e ativação do set = cadastro manual (dz26_set_sea_bis)");
  const v = spawnSync(process.execPath, ["packages/data/scripts/validate.mjs"], { cwd: tmp, encoding: "utf8" });
  ok(v.status === 0, "validador do motor aceita a mudança gerada (dados:validar na cópia)");
  const r3 = aplicarMudancas({ dirDados, mudancas: [{ ...mud[0], item: { ...m.item, ef: { ...m.item.ef, Res: 9999 } }, contribuicaoId: "sub-999" }], agora, runId: "T2" });
  ok(r3.conflitos.length === 1 && lerJSON(path.join(dirDados, "packs/comunidade-2026-12/items.json")).find(i => i.id === m.item.id).ef.Res === 2000, "mesmo id vindo de OUTRA contribuição não sobrescreve (conflito registrado)");
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---- estados, eventos (trigger simulado) e ETA no banco simulado
{
  const agora = new Date("2026-12-25T21:05:00Z"), db = criarMock(estado0(), { dirImagens: path.join(FX, "imagens"), agora: () => agora });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "calc9d-pl-fetch-"));
  const pend = await buscarPendentes(db, { trabalho: tmp, agora, runId: "T", execucaoDb: "00000000-0000-4000-8000-0000000000aa" });
  ok(pend.length === 4 && pend.every(p => p.imagens.length === 1 && !p.problemas.length && p.tentativas === 1), "fetch-pending reivindica as 4 pendentes e baixa 1 print de cada (sha256 confere)");
  ok(db.db.submissions.find(s => s.id === S(1)).pipeline_run_id === "00000000-0000-4000-8000-0000000000aa", "submissions.pipeline_run_id aponta para a execução");
  ok((await buscarPendentes(db, { trabalho: tmp, agora, runId: "T" })).length === 0, "segunda busca não pega nada (já em em_analise)");
  const r = await aplicarResultados(db, [{ id: S(1), para: "aguardando_revisao", resumo: { acao: "novo", mensagem: "Item lido" } }, { id: S(3), para: "recusado", resumo: {} },
    { id: S(2), para: "recusado", motivo: "duplicado", resumo: { mensagem: "Já está na ferramenta", contribuicao_original: S(0) } }], { runId: "T", prUrl: "https://github.com/x/y/pull/9", versao: "1.1.0", agora });
  ok(r.feitos.length === 2 && r.erros.length === 1 && /motivo/.test(r.erros[0].msg), "recusa sem motivo é barrada pelas regras de fluxo.js");
  const s2 = db.db.submissions.find(s => s.id === S(2)), s1 = db.db.submissions.find(s => s.id === S(1));
  ok(s2.rejection_reason === "duplicado" && s2.rejection_note === "Já está na ferramenta" && s2.duplicate_of === S(0) && s2.eta === null, "recusa grava rejection_reason/rejection_note/duplicate_of e zera o ETA");
  ok(s1.status_note === "Item lido" && s1.result_pack_version === "1.1.0" && s1.pr_url.endsWith("/pull/9") && s1.eta_reason !== "Item lido", "revisão grava pr_url, result_pack_version e a mensagem em status_note (eta_reason continua sendo a explicação do ETA)");
  const fila = await recalcularFila(db, { agora }), f = id => fila.find(x => x.id === id);
  const an = id => db.db.submissions.find(s => s.id === id).analyzed_at;
  ok(f(S(1)).eta === etaEsperado({ estado: "aguardando_revisao", agora, analisadoEm: an(S(1)) }) && f(S(0)).eta === etaEsperado({ estado: "aguardando_revisao", agora, analisadoEm: an(S(0)) }), `ETA em aguardando_revisao = analyzed_at + ${SLA_T.revisaoHoras} h + ${SLA_T.publicacaoHoras} h`);
  ok(f(S(4)).posicao_fila === null && f(S(4)).eta === etaEsperado({ estado: "em_analise", agora }), `em_analise (sem resultado ainda): sem posição, ETA = agora + ${SLA_T.revisaoHoras} h + ${SLA_T.publicacaoHoras} h`);
  await aplicarResultados(db, [{ id: S(3), para: "recebido", resumo: {} }, { id: S(4), para: "recebido", resumo: {} }], { runId: "T", agora });
  const fila2 = await recalcularFila(db, { agora }), g = id => fila2.find(x => x.id === id);
  ok(g(S(3)).posicao_fila === 1 && g(S(4)).posicao_fila === 2 && g(S(4)).eta === etaEsperado({ estado: "recebido", agora, posicao: 2 }), "devolvidas à fila: posição 1..n por ordem de envio; ETA = próxima execução + revisão + publicação");
  ok(await db.falhasAnteriores(S(3)) === 1, "falhas anteriores contadas pela trilha de eventos (em_analise → recebido)");
  const sem = await marcarPublicados(db, { prUrls: ["https://github.com/x/y/pull/9"], versao: "1.1.0", agora });
  ok(sem.feitos.length === 0 && sem.pendentes[0]?.id === S(1) && /payload/.test(sem.pendentes[0].motivo) && s1.status === "aguardando_revisao", "pós-deploy sem payload não publica (não dá para conferir que foi ao ar)");
  // payload apontando para um item que NÃO está nos dados publicados → continua pendente
  s1.payload = { formato: "calc9d-extracao", versao: 1, itens: [{ id: "cm_nao_existe", nome: "Não Existe", ef: { Crit: 1 } }], acoes: [{ proposta_id: "cm_nao_existe", item_id: "cm_nao_existe", nome: "Não Existe", acao: "novo" }] };
  const fora = await marcarPublicados(db, { versao: "1.1.0", agora });
  ok(fora.feitos.length === 0 && /ainda não está/.test(fora.pendentes.find(p => p.id === S(1))?.motivo || ""), "item ainda fora dos dados publicados → não publica (moderador vê pendente)");
  // moderador aprova (simulado) e o item está no catálogo → publicado com o item
  s1.status = "aprovado";
  s1.payload = { formato: "calc9d-extracao", versao: 1, itens: [{ id: "red_bag1", nome: "Red Christmas Bag 1 (M)", ef: {} }], acoes: [{ proposta_id: "red_bag1", item_id: "red_bag1", nome: "Red Christmas Bag 1 (M)", acao: "novo" }] };
  const pub = await marcarPublicados(db, { prUrls: ["https://github.com/x/y/pull/9"], versao: "1.1.0", agora });
  const pub2 = await marcarPublicados(db, { prUrls: ["https://github.com/x/y/pull/9"], versao: "1.1.0", agora });
  ok(eq(pub.feitos, [S(1)]) && pub2.feitos.length === 0 && s1.status === "publicado" && s1.published_at && s1.eta === null, "pós-deploy publica aprovado que está no ar; repetir não faz nada");
  ok(s1.published_item_id === "red_bag1" && s1.published_item_name === "Red Christmas Bag 1 (M)" && s1.result_pack_version === "1.1.0", "grava published_item_id/name e a versão publicada");
  ok(db.db.submission_events.filter(e => e.submission_id === S(1)).map(e => e.to_status).join(">") === "em_analise>aguardando_revisao>publicado", "trilha de auditoria (o 'aprovado' simulado aqui não passa pelo mock)");
  const conf = { itens: [{ id: "cm_spear", nome: "Dark Soul Spear", ef: { WD: 180 } }], acoes: [{ proposta_id: "cm_spear", item_id: "spear", acao: "conflito", ef_completo: indice.porId.get("spear").ef }] };
  ok(conferirNoAr(conf, indice).ok && !conferirNoAr({ ...conf, acoes: [{ ...conf.acoes[0], ef_completo: undefined }] }, indice).ok, "conflito só conta como publicado quando o catálogo no ar tem os valores propostos");
  let barrado = ""; try { await db.transitar(S(1), "publicado", { estado: "recebido" }); } catch (e) { barrado = e.message; }
  ok(/transição inválida/.test(barrado), "transição proibida (publicado → recebido) é barrada");
  fs.rmSync(tmp, { recursive: true, force: true });
}

// ---- payload para a moderação/pós-deploy
{
  const p = montarPayload([{ acao: "novo", item: { id: "cm_a", nome: "A", tipo: "Hat", ef: { Res: 1 } }, set: { nome: "S", linhas: [] }, setId: "cm_set_s" },
    { acao: "conflito", item: { id: "cm_b", nome: "B", tipo: "arma", ef: { WD: 1 } }, existente: { id: "b", pacote: "base" }, diferencas: [{ chave: "WD", lido: 1, catalogo: 2 }] }]);
  ok(p.formato === "calc9d-extracao" && p.itens[0].nome === "A" && p.sets.cm_set_s && p.acoes[1].item_id === "b" && p.acoes[1].proposta_id === "cm_b" && p.acoes[1].diferencas.length === 1, "payload v1: itens + sets + acoes (proposta × catálogo)");
  ok(montarPayload([]) === null, "sem item lido → payload null");
}
// ---- retenção do Storage (mock com a mesma regra de public.storage_cleanup_candidates)
{
  const futuro = new Date("2027-02-10T00:00:00Z"), est = estado0();
  const base = est.submissions[1];
  const mk = (id, status, quando, extra = {}) => ({ ...base, id, status, updated_at: quando, created_at: quando, published_at: status === "publicado" ? quando : null, rejection_reason: status === "recusado" ? "ilegivel" : null, ...extra });
  est.submissions.push(mk("c-canc", "cancelado", "2027-02-01T00:00:00Z"), mk("c-rec", "recusado", "2027-01-05T00:00:00Z"), mk("c-rec-novo", "recusado", "2027-02-05T00:00:00Z"), mk("c-pub", "publicado", "2026-11-01T00:00:00Z"), mk("c-aberta", "recebido", "2026-01-01T00:00:00Z"));
  est.submission_images.push(...["c-canc", "c-rec", "c-rec-novo", "c-pub", "c-aberta"].map((id, k) => ({ id: 900 + k, submission_id: id, storage_path: `u/${id}/1.webp`, sha256: String(k).repeat(64), bytes: 1000, mime_type: "image/webp", width: 1, height: 1 })));
  const db = criarMock(est, { agora: () => futuro });
  const sim = await limparStorage(db, { simular: true });
  ok(sim.candidatos === 3 && sim.porMotivo.retencao_cancelado === 1 && sim.porMotivo.retencao_recusado === 1 && sim.porMotivo.retencao_publicado === 1 && !db.db.storage_apagados, "simular: cancelado ≥7d, recusado ≥30d e publicado ≥90d; recusado recente e aberta ficam; nada apagado");
  const r = await limparStorage(db);
  ok(r.apagados === 3 && r.marcados === 3 && db.db.storage_apagados.length === 3 && !db.db.storage_apagados.includes("u/c-aberta/1.webp"), "apaga pela API do Storage e marca purged_at; contribuição aberta nunca perde print");
  ok((await limparStorage(db)).candidatos === 0 && db.db.submission_images.filter(i => i.purged_at).length === 3, "idempotente: apagadas não voltam; linhas (sha256) ficam para o dedupe");
  const orc = await db.candidatosLimpeza(10, { t: futuro, ret: { canceladoDias: 999, recusadoDias: 999, publicadoDias: 999, orcamentoBytes: 1000 } });
  ok(orc.length === 1 && orc[0].reason === "orcamento" && orc[0].submission_id === "c-rec-novo", "orçamento estourado: sai o final mais antigo ainda presente, só até caber");
}

// ---- cliente REST real com fetch falso (sem rede)
{
  const chamadas = [];
  const fetchImpl = async (url, op) => { chamadas.push({ url, op }); return { ok: true, status: 200, text: async () => "[{\"id\":\"a\",\"estado\":\"em_analise\"}]" }; };
  const cli = criarCliente({ url: "https://exemplo.supabase.co", chave: "service-role-de-teste", fetchImpl });
  const row = await cli.transitar("a", "recebido", { estado: "em_analise", execucao_db: "r1" });
  const c = chamadas[0];
  ok(row?.id === "a" && c.op.method === "PATCH" && c.url.includes("/rest/v1/submissions?id=eq.a&status=eq.recebido") && eq(JSON.parse(c.op.body), { status: "em_analise", pipeline_run_id: "r1" })
    && c.op.headers.Authorization === "Bearer service-role-de-teste" && c.op.headers.Prefer === "return=representation", "transição condicional em submissions (PATCH com status esperado) — duas execuções nunca pegam a mesma");
  await cli.recalcularFila();
  ok(chamadas[1].url.endsWith("/rest/v1/rpc/recompute_queue") && chamadas[1].op.method === "POST", "fila recalculada pela RPC recompute_queue() do backend");
  await cli.apagarArquivos(["u/s/1.webp"]); await cli.marcarApagadas(["u/s/1.webp"]);
  ok(chamadas[2].url.endsWith("/storage/v1/object/submissions") && chamadas[2].op.method === "DELETE" && eq(JSON.parse(chamadas[2].op.body), { prefixes: ["u/s/1.webp"] })
    && chamadas[3].url.endsWith("/rest/v1/rpc/mark_images_purged") && eq(JSON.parse(chamadas[3].op.body), { p_paths: ["u/s/1.webp"] }), "limpeza: DELETE na API do Storage + RPC mark_images_purged");
  let erro = ""; try { criarCliente({ url: "", chave: "" }); } catch (e) { erro = e.message; }
  ok(/obrigatórios/.test(erro), "sem SUPABASE_URL/SERVICE_ROLE_KEY o cliente real se recusa a rodar");
}

// ---- dry-run de ponta a ponta (pulado quando esta suíte roda DENTRO do portão de uma execução do pipeline)
if (process.env.CALC9D_PIPELINE_ANINHADO) ok(true, "dry-run de ponta a ponta pulado (execução aninhada no portão)");
else {
  const r = spawnSync(process.execPath, [path.join(PIPELINE, "scripts/run.mjs"), "--dry-run", "--json"], { encoding: "utf8", cwd: RAIZ });
  let rel = null; try { rel = JSON.parse(r.stdout); } catch {}
  const esp = lerJSON(path.join(FX, "cenario.json")).esperado;
  ok(r.status === 0 && rel, "dry-run termina sem erro");
  if (rel) {
    ok(Object.entries(esp).every(([id, [estado, acao]]) => { const e = rel.estados.find(x => x.id === id); return e && e.status === estado && e.acao === acao; }), "estados finais = esperado (novo→revisão, duplicado, ilegível, spear = duplicado pela convenção C3)");
    ok(rel.estados.find(e => e.id === S(1))?.payload_itens?.[0] === "[Mystic Sea] Black Iron Scale Helm (M)", "payload com os campos lidos gravado na contribuição em revisão");
    ok(rel.pos_deploy?.publicadas?.some(p => p.id === S(1) && p.item === "cm_mystic_sea_black_iron_scale_helm_m") && rel.pos_deploy.pendentes.some(p => p.id === S(0)), "pós-deploy simulado após o merge: publica o item novo que está nos dados; o antigo sem payload fica pendente");
    ok(rel.validacao_ok && rel.versao_dados === PROX_MINOR && rel.novas_miniaturas.length === 1, `portão do validador verde na cópia, versão ${PROX_MINOR}, 1 miniatura nova`);
    ok(rel.comandos_git.some(c => c.startsWith("gh pr create")) && !rel.comandos_git.some(c => /merge/.test(c)), "PR aberto (simulado) e sem auto-merge (desligado por padrão)");
    ok(rel.execucao_db[0]?.processed === 4 && rel.execucao_db[0]?.finished_at && rel.execucao_db[0]?.log?.estado === "ok", "pipeline_runs fechado (processed, finished_at, log com as decisões)");
    fs.rmSync(rel.temporario, { recursive: true, force: true });
  }
}

console.log(falhas ? `\n${falhas} FALHA(S)` : "\nPIPELINE OK"); process.exit(falhas ? 1 : 0);
