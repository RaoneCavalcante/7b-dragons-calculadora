# services/pipeline — prints da comunidade → atualização de dados (agentes Claude)

A comunidade envia prints de tooltips pelo site. Esses prints ficam no Supabase: a linha vai em `submissions` e os
arquivos no bucket privado `submissions`. Duas vezes por dia uma sessão Claude agendada roda este pipeline. Em cada
execução ela:

1. lê os prints;
2. transcreve os itens;
3. confere se já existem no catálogo;
4. gera a mudança de dados (pacote + miniatura + CHANGELOG + versão);
5. valida tudo com os mesmos portões do CI;
6. abre um **pull request** para o moderador;
7. devolve a cada contribuição o estado, a mensagem e a previsão (ETA).

Nada vai ao ar sem PR revisado e CI verde. O moderador **aprova** (`aprovado`) no site ou faz o merge no GitHub; **só o
pós-deploy** (`scripts/post-deploy.mjs`, job do `deploy-pages.yml`) marca `publicado`, e só depois de conferir que o
item está nos dados que foram ao ar.

Contratos usados aqui:
- `packages/contrib/src/fluxo.js`: estados, `QUEM_PODE`, `LIMITES_ENVIO`, `estimarETA`.
- `services/supabase/README.md` e as `migrations/`: tabelas, triggers e `recompute_queue()`.
- `packages/engine/API.md`: formato do pacote e chaves de efeito.
- `ARQUITETURA.md`.

## 1. Fluxo de ponta a ponta

```mermaid
flowchart TD
  U[Jogador logado] -->|"insert submissions (recebido)<br/>upload ≤5 prints, 2 MB"| SB[(Supabase<br/>submissions · submission_images<br/>bucket privado submissions)]
  CRON[[Agendamento 09:00 / 21:00 UTC]] --> S[Sessão Claude nova<br/>prompt: AGENT_PROMPT.md]
  S -->|"1 · run.mjs preparar<br/>(service role)"| SB
  SB -->|"recebido → em_analise<br/>(PATCH condicional)"| W[.trabalho/entrada/&lt;id&gt;/1.png …]
  W -->|"2 · visão: transcreve linhas,<br/>tipo, set, caixa do ícone"| X[.trabalho/extracoes/&lt;id&gt;.json]
  X -->|"3 · run.mjs concluir"| D{conciliação<br/>dedupe.mjs}
  D -->|novo| B[build-pack-change<br/>packs/comunidade-AAAA-MM + thumbs + CHANGELOG + versão]
  D -->|conflito / baixa confiança| R[revisoes/&lt;execução&gt;.json<br/>NÃO entra nos dados]
  D -->|duplicado / ilegível / não é item| N[recusado + motivo + mensagem]
  B --> V{portões<br/>dados:validar · npm test · smoke visual}
  R --> V
  V -->|falhou| F[descarta a mudança<br/>em_analise → recebido · tentativa+1]
  V -->|ok| PR[branch dados/comunidade-&lt;execução&gt;<br/>+ PR com resumo]
  PR --> ST[em_analise → aguardando_revisao<br/>pr_url · result_pack_version · status_note · payload]
  N --> Q
  F --> Q
  ST --> Q["recompute_queue()<br/>posição + ETA de toda a fila"]
  Q --> RUN[(pipeline_runs: fim, processadas, erros, log)]
  PR -->|"CI pipeline-checks.yml + revisão humana"| M{moderador}
  M -->|merge| DEP[deploy-pages.yml → Pages]
  M -->|"aprova no painel"| AP[aprovado]
  AP --> DEP
  DEP -->|"post-deploy.mjs<br/>(confere o item no ar)"| P[aguardando_revisao / aprovado → publicado<br/>published_at · versão · published_item_id]
  M -->|"recusa no painel (moderate_submission)"| X2[recusado]
  M -->|pede nova análise| EA[em_analise]
```

### Estados e quem muda (espelho de `QUEM_PODE`)

| De → para | Quem | Quando | Campos gravados |
|---|---|---|---|
| (novo) → `recebido` | autor (site) | envio | o banco preenche `queue_position`, `eta` |
| `recebido` → `cancelado` | autor | desistiu antes da análise | — |
| `recebido` → `em_analise` | **pipeline** | `preparar` (PATCH só se ainda estiver em `recebido`) | `pipeline_run_id` |
| `em_analise` → `aguardando_revisao` | **pipeline** | item novo, miniatura nova, conflito ou leitura duvidosa, sempre com PR | `pr_url`, `result_pack_version`, `analyzed_at`, `status_note` (mensagem), `payload` (campos lidos) |
| `em_analise` → `recusado` | **pipeline** | duplicado, ilegível, não é item, sha256 divergente, falha repetida | `rejection_reason`, `rejection_note` (mensagem), `duplicate_of` (print repetido) |
| `em_analise` → `recebido` | **pipeline** | a validação falhou ou o agente não leu o print: tenta de novo na próxima execução | — (a falha fica na trilha de eventos) |
| `aguardando_revisao` → `aprovado` | moderador (não o próprio envio) | conferiu os valores no painel | `status_note` (nota opcional) |
| `aguardando_revisao`/`aprovado` → `publicado` | **só o pós-deploy** (pipeline) | PR mergeado + deploy feito + item conferido nos dados publicados | `published_at`, `result_pack_version`, `published_item_id`, `published_item_name` |
| `aguardando_revisao`/`aprovado` → `recusado` / `em_analise` | moderador | recusa no painel / pede ajustes | motivo + nota (`rejection_note`) / nota (`status_note`, o autor vê) |

A trilha `submission_events` é gravada **só pelo trigger** do banco: de → para, ator e nota. O detalhe de cada decisão
fica em três lugares:
- `pipeline_runs.log`;
- o log JSONL da execução;
- o corpo do PR.

### Regra do ETA (recalculada em toda execução)

`estimarETA` (`fluxo.js`) e `public.compute_eta` (backend) aplicam a mesma regra. O backend tem um teste de paridade
com 200 casos.

- **`recebido`**: próxima execução + (⌈posição/40⌉ − 1) execuções + 48 h de revisão + 1 h de publicação.
  - A posição conta só quem ainda está em `recebido`, em ordem de envio.
- **`em_analise`**: agora + 49 h.
- **`aguardando_revisao`** e **`aprovado`**: `analyzed_at` + 48 h + 1 h, nunca no passado.
- **Estados finais**: sem ETA.

No fim de cada execução o pipeline chama `rpc/recompute_queue`, que recalcula posição e ETA de **toda** a fila aberta.
Assim, quem enviou vê a previsão andar mesmo sem a própria contribuição ter sido tocada.

Horários e capacidade ficam em `config.json → sla` e precisam bater com o agendamento real e com `app_settings`.

Exemplo do dry-run:
- envio às 10:00 UTC de 25/12, analisado às 21:05: previsão **27/12 22:05 UTC** (19:05 em Brasília);
- se voltar para a fila: próxima execução (26/12 09:00) + 49 h = 28/12 10:00 UTC.

## 2. Falhas e casos especiais (nunca sobrescreve em silêncio)

| Situação | O que o pipeline faz | O usuário vê |
|---|---|---|
| Print ilegível (pequeno, borrado, foto da tela) | agente grava `legivel:false, motivo:"ilegivel"` → **recusado/ilegivel** | `rejection_note` com o que fazer ("envie com Print Screen, tooltip inteiro…") e o botão **Enviar de novo** (abre o envio com tipo e nome preenchidos). Não existe estado "precisa de informação" de propósito: veja "Decisões" no `ENTREGA.md` |
| Não é tooltip de item | **recusado/nao_e_item** | mensagem |
| Item já no catálogo, mesmos valores (na forma canônica **ou** na forma "completa" da convenção C3: + opções [grau] + WD do scroll) | **recusado/duplicado** | "Já está na ferramenta: *nome* (*id*, pacote *x*)" |
| Mesmo print já enviado (sha256 igual em outra contribuição) | **recusado/duplicado**, `duplicate_of` = contribuição original | mensagem + link |
| Item já existe, **valores diferentes** (ou nível de refino/scroll diferente) | **não muda os dados**. Grava a proposta e as diferenças em `services/pipeline/revisoes/<execução>.json`, que vai no PR → **aguardando_revisao** | "Valores diferentes do catálogo: o moderador vai conferir" |
| Leitura com confiança < 0,8 ou extração fora das regras (ex.: Sealed Extension num chapéu, roupa +16) | tratado como conflito (revisão), nunca cadastrado direto | idem |
| Item que existe no catálogo sem miniatura | registro `_mesclar` só com `thumb` (versão PATCH) | "aguardando aprovação" |
| sha256 do arquivo ≠ sha256 declarado no envio | **recusado/dados_conflitantes** | "envie de novo pelo site" |
| Validação/testes falharam | `git checkout` dos dados; contribuições voltam para **recebido**. Na 3ª falha seguida: **recusado/outro** e o moderador cadastra à mão | ETA recalculado |
| Agente não produziu extração para uma contribuição | volta para **recebido** | ETA recalculado |
| Duas execuções ao mesmo tempo | a transição `recebido → em_analise` é um PATCH condicional; a segunda execução não pega nada | — |

## 3. Segurança

- **Service role** (`SUPABASE_SERVICE_ROLE_KEY`):
  - fica **só** no cofre de segredos do ambiente agendado (secrets do ambiente Claude ou GitHub Actions secrets);
  - nunca vai no repositório, em `config.js`, em `dist/` ou em log;
  - `criarCliente` recusa rodar sem ela e exige `https`;
  - o site usa só a chave pública (anon/publishable).
- **Token do GitHub** com o menor privilégio possível:
  - um GitHub App ou um fine-grained PAT **só deste repositório**, com `contents: write` e `pull_requests: write`;
  - sem `admin`, sem `workflows`, sem acesso a secrets.
- **Proteção da `main`**:
  - PR obrigatório;
  - checks `ci` e `pipeline-checks` obrigatórios;
  - 1 aprovação.
- **`check-pr.mjs` no CI**: um PR da branch `dados/comunidade-*` só pode alterar `packages/data/**` e
  `services/pipeline/revisoes/*.json`. Se o agente for enganado por um print malicioso, ele não consegue mexer em
  código.
- **Prompt injection**: o texto dos prints é **dado**, nunca instrução. O `AGENT_PROMPT.md` manda ignorar qualquer
  texto do print que peça ações. O mapeamento de efeitos é determinístico (`lib/mapeamento.mjs`): o agente só
  transcreve as linhas.
- **Miniaturas**:
  - geradas pelo próprio pipeline (recorte → webp 64×64), com nome = sha256 dos bytes;
  - `check-pr` barra arquivo fora do padrão, maior que 200 KB ou `thumb` com URL externa.
- **Privacidade**:
  - os prints continuam no bucket privado; o PR não publica o print;
  - o PR cita só o id da contribuição; nada de e-mail ou nome do usuário.

## 4. Limites por execução

| Limite | Valor | Onde |
|---|---|---|
| Contribuições por execução | 40 (`sla.capacidade`) | `config.json` (= `app_settings`) |
| Imagens por contribuição / bytes | 5 / 2 MB, só PNG/JPEG/WEBP (assinatura conferida) | `LIMITES_ENVIO` (`fluxo.js`) |
| Tentativas antes de recusar por falha técnica | 3 | `config.json → limites.tentativasMax` |
| Tempo máximo da sessão | 45 min (o agente para de ler prints novos depois de ~30 min e conclui) | `config.json` + `AGENT_PROMPT.md` |
| Confiança mínima para cadastrar direto | 0,8 | `config.json → confiancaMinima` |

## 5. Idempotência (reexecutar nunca duplica)

- **Fila**: só pega `recebido`, com PATCH condicional (`status=eq.recebido`). Repetir o `preparar` não pega nada.
- **Item**: o id vem do nome normalizado (`cm_<nome>`). Reaplicar substitui o registro pelo mesmo conteúdo. Se o mesmo
  id vier de *outra* contribuição, vira conflito e não sobrescreve.
- **Miniatura**: o nome é o sha256 do webp. O mesmo recorte gera o mesmo arquivo (teste garante).
- **Versão e CHANGELOG**: uma entrada por execução, marcada com `<!-- execução <id> -->`. Reaplicar reescreve a mesma
  entrada sem subir a versão de novo.
- **Branch e PR**:
  - a branch é `dados/comunidade-<AAAA-MM-DD-hhZ>`, ou seja, uma por janela agendada;
  - reexecutar na mesma janela retoma a branch remota e **edita** o PR que já existe (`gh pr view` → `gh pr edit`).
- **Publicação**: `post-deploy` só move `aguardando_revisao`/`aprovado → publicado` quando **tudo** o que a contribuição
  trouxe está nos dados publicados (novo: o item proposto existe; miniatura: o item tem `thumb`; conflito: o catálogo
  agora tem os valores propostos). Sem `payload` ou com algo faltando, fica pendente e aparece no log. Repetir o deploy
  não faz nada.
- **Retenção**: `cleanup-storage.mjs` (fase `run.mjs limpar`) apaga do Storage os prints finais antigos
  (cancelado 7 d, recusado 30 d, publicado 90 d, orçamento 800 MB) e marca `purged_at`. O sha256 fica para o dedupe.
- Teste: `aplicarMudancas` duas vezes com a mesma entrada → os 5 arquivos ficam byte a byte iguais.

## 6. Auditoria

- **`submission_events`**: cada transição (trigger do banco), com ator `pipeline` e nota da recusa.
- **`pipeline_runs`**:
  - abre com `started_at`;
  - fecha com `finished_at`, `processed`, `errors` e `log`, que guarda o JSON com o resumo e as decisões de cada
    contribuição: ação, itens, diferenças.
- **`.trabalho/auditoria-<execução>.jsonl`**:
  - uma linha por evento: preparar, decisão, pacote, validação, PR, fim;
  - o agente cola o resumo no relatório final.
- **PR**: itens adicionados, conflitos com diferenças campo a campo, recusas com motivo, resultado de cada portão.
- **`services/pipeline/revisoes/<execução>.json`**: proposta completa de cada conflito, versionada junto com o PR.

## 7. Arquivos

```
services/pipeline/
  README.md · AGENT_PROMPT.md (prompt da sessão agendada) · config.json · .gitignore (.trabalho/)
  lib/
    comum.mjs        caminhos, normalização de nome, ids estáveis, janela da execução, auditoria JSONL
    mapeamento.mjs   linha de tooltip → chave de efeito (tabela de regras) + regras de domínio
    item.mjs         extração → item/set calc9d-pacote (reaproveita set existente pelo nome)
    supabase.mjs     cliente REST/Storage (service role) + mock com o mesmo esquema e o comportamento dos triggers
    thumb.mjs/.py    recorte do ícone → webp 64×64 (sharp, ou Python/Pillow como alternativa)
    git.mjs          branch/commit/push/PR via git + gh (no dry-run só registra)
  scripts/
    fetch-pending.mjs      1 · reivindica e baixa os prints (confere tipo, tamanho, sha256)
    dedupe.mjs             3 · novo / duplicado / conflito / melhoria de miniatura
    build-pack-change.mjs  4 · pacote do mês + miniaturas + manifest + versão + CHANGELOG (idempotente)
    validate.mjs           5 · dados:validar + npm test (+ build e smoke visual com --visual)
    update-status.mjs      7 · grava estados no banco + recompute_queue
    post-deploy.mjs        8 · marca publicado depois do deploy (só o que está nos dados publicados)
    cleanup-storage.mjs    9 · retenção dos prints no Storage (fase "limpar")
    check-pr.mjs           CI · escopo do PR do bot + higiene das miniaturas
    run.mjs                orquestrador: preparar | concluir | --dry-run
  fixtures/  supabase-estado.json · cenario.json · imagens/ (4 prints reais) · extracoes/ (o que a visão leu)
  test/pipeline.test.mjs   testes + dry-run de ponta a ponta (entra no npm test)
  revisoes/                criada pelo pipeline, um JSON por execução que teve conflito
.github/workflows/pipeline-checks.yml   portão dos PRs que mudam dados
```

## 8. Rodar

```bash
node services/pipeline/scripts/run.mjs --dry-run          # tudo offline: fixtures + banco simulado + cópia em /tmp
node services/pipeline/scripts/run.mjs --dry-run --json   # relatório + diff em JSON
node services/pipeline/test/pipeline.test.mjs             # testes do pipeline (também rodam no npm test)

# execução real (na sessão agendada, com os secrets no ambiente)
node services/pipeline/scripts/run.mjs preparar
#   … agente grava services/pipeline/.trabalho/extracoes/<id>.json …
node services/pipeline/scripts/run.mjs concluir --visual
```

O dry-run usa 4 prints reais:
1. o elmo [Mystic Sea], que é a imagem 31 do docx. O catálogo da cópia é recuado para antes de `novos-dez2026`, então
   ele aparece como **item novo**;
2. a Red Christmas Bag 1 (M): **duplicado**;
3. um print reduzido e borrado: **ilegível**;
4. a Dark Soul Spear +18 +2: **duplicado**. O pacote base soma as opções [grau] e os 20% de WD do scroll +2 no `ef`;
   pela convenção C3 o dedupe compara também essa forma "completa" e reconhece o item (antes virava conflito).

Depois das duas fases o dry-run também **simula o pós-deploy** sobre a cópia (como se o PR tivesse sido mesclado): o
elmo novo vira `publicado` com `published_item_id`, e a contribuição antiga sem `payload` fica pendente. E roda o passo
`limpar` em modo simulação.

Resultado: o item e o set gerados pelo pipeline são **idênticos** ao cadastro feito à mão a partir do mesmo print
(teste `dz26_sea_bis_hat` / `dz26_set_sea_bis`).

## 9. Pós-deploy e limpeza (já ligados)

- `deploy-pages.yml` tem o job **`post-deploy`** (depois do `deploy`, só com `contents: read`): roda
  `node services/pipeline/scripts/post-deploy.mjs` com `SUPABASE_URL`/`SUPABASE_SERVICE_ROLE_KEY` dos secrets. Sem os
  secrets, é pulado. Sem `--pr`/`PR_URLS`, ele confere todas as contribuições que esperam deploy — é seguro porque só
  publica o que está no checkout publicado.
- A tarefa agendada roda `node services/pipeline/scripts/run.mjs limpar` no fim de cada execução (AGENT_PROMPT.md,
  passo 4.1). Para ver sem apagar: `run.mjs limpar --simular`.

## 10. Convenções de mapeamento (unificadas na integração)

Ver o cabeçalho de `lib/mapeamento.mjs`:
- **C1** "Reduce Skill Cooldown/Recast N%" = só `Cooldown`; "Re-casting time N%" = `CastTime`.
- **C2** ef canônico de arma = só linhas fixas no refino/scroll de referência; opções `[X][N grade]` e o bônus de WD do
  scroll vão para a nota.
- **C3** o dedupe compara também a forma "completa" (C2 + opções [grau] + `SCROLL_WD[scroll_ref]`, hoje `+2 = 20%`,
  `+1` não medido), porque itens medidos de um personagem real (pacote base) somam tudo. Nenhum dado existente mudou.
