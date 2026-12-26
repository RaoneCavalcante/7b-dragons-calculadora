# ENTREGA — calc9d-web (7B SevenB | Dragons)

Calculadora de atributos do 9Dragons Awaken como site estático, com envio de prints pela comunidade, moderação e um
pipeline de agentes que transforma prints em atualização de dados por pull request.

Este documento fecha a fase de **integração**: backend (Supabase), site (contribuição/PWA) e pipeline agora concordam
entre si, com testes nos três lados. Nenhuma conta, projeto, repositório remoto ou tarefa agendada foi criado: tudo o
que depende do dono está no checklist da seção 5.

---

## 1. O que existe

| Peça | Onde | O que faz |
|---|---|---|
| Motor | `packages/engine` | cálculo de atributos (regras medidas nos prints), catálogo e validação de pacotes |
| Dados | `packages/data` | catálogo versionado: `manifest.json`, `packs/<id>/`, `thumbs/<sha16>.webp`, `CHANGELOG.md` |
| Idiomas | `packages/i18n` | en / pt / es / vi (mesmas chaves nos 4) |
| Fluxo das contribuições | `packages/contrib/src/fluxo.js` | **fonte única** de estados, quem pode mudar cada estado, limites de envio, retenção e regra do ETA |
| Site | `apps/web` | interface (igual à v4), envio de prints (`src/contrib/`, `src/ui/19-contribuir.js`), PWA (`src/ui/20-pwa.js`) |
| Backend | `services/supabase` | Postgres + Auth + Storage: 6 migrações, RLS em tudo, triggers de transição, ETA, rate limit, retenção |
| Pipeline | `services/pipeline` | lê prints (sessão Claude agendada), concilia com o catálogo, gera pacote + miniatura, valida, abre PR, devolve estados; pós-deploy e limpeza |
| QA | `qa/` | Playwright: slot, tooltip, idiomas, contribuição, checador visual, v14, modais, revisão, paridade com a v4 |
| CI/CD | `.github/workflows` | `ci.yml` (todo push/PR), `pipeline-checks.yml` (PRs de dados), `deploy-pages.yml` (Pages + pós-deploy) |

## 2. Como as peças se conectam

```
jogador ──login Discord/Google──▶ site (chave pública) ──insert + upload──▶ Supabase
                                                                  │  submissions (recebido) + Storage privado
tarefa agendada 09:05/21:05 UTC (AGENT_PROMPT.md, service role) ◀─┘
   run.mjs preparar   → recebido → em_analise, baixa os prints
   (agente lê os prints e grava as extrações)
   run.mjs concluir   → concilia, pacote/miniatura, portões, PR dados/comunidade-<janela>
                        → aguardando_revisao (status_note + payload com os campos lidos) ou recusado (motivo + nota)
                        → recompute_queue() (posição e ETA de toda a fila)
   run.mjs limpar     → retenção dos prints no Storage
moderador (site) ──── aprova (→ aprovado) / pede ajustes com nota (→ em_analise) / recusa com motivo
moderador (GitHub) ── revisa e faz merge do PR (main protegida, CI verde)
deploy-pages.yml ──── build + testes → Pages → job post-deploy: confere cada item nos dados publicados
                        → publicado + published_item_id/name + versão  (o botão "Abrir na calculadora" usa isso)
```

Estados (`fluxo.js` = `private.status_transitions`, teste de paridade):

| De → para | Pipeline | Moderador/admin | Autor |
|---|---|---|---|
| recebido → em_analise | ✔ | | |
| recebido → recusado | ✔ | ✔ | |
| recebido → cancelado | | | ✔ |
| em_analise → aguardando_revisao / recebido | ✔ | | |
| em_analise → recusado | ✔ | ✔ | |
| aguardando_revisao → aprovado | | ✔ (não o próprio envio; admin pode) | |
| aguardando_revisao → recusado / em_analise | ✔ | ✔ | |
| aguardando_revisao → publicado | ✔ só pós-deploy | | |
| aprovado → publicado | ✔ só pós-deploy | | |
| aprovado → recusado / em_analise | | ✔ | |

## 3. O que esta integração fechou

1. **Campos lidos pelo pipeline** — `submissions.payload` (jsonb, formato `calc9d-extracao` v1: `itens`, `sets`,
   `acoes` com proposta × catálogo e diferenças). Só a service role grava (o insert do usuário perdeu a coluna e o
   trigger zera); dono e staff leem pela RLS; `moderation_queue()` devolve o payload. O pipeline grava em toda
   contribuição com item lido (`run.mjs → montarPayload`). O painel mostra resultado (novo/conflito/duplicado),
   campos e diferenças campo a campo.
2. **Nota de "pedir ajustes"** — nova coluna `status_note`: `moderate_submission(p_note)` grava a nota nas transições
   que não são recusa (na recusa continua em `rejection_note`); o pipeline grava ali o resumo da análise (antes usava
   `eta_reason`, que voltou a ser só a explicação do ETA). A nota some na próxima transição e fica no histórico
   (`submission_events.note`). O autor vê em "Meus envios" e o moderador no cartão da fila.
3. **`my_submissions()`** devolve `status_note`, `analyzed_at`, `published_at`, `published_item_id`,
   `published_item_name` e `notes`. O pós-deploy preenche o item publicado; "Abrir na calculadora" usa o id (nome
   atual do catálogo) e cai para o nome gravado.
4. **Quem publica** — escolhida a opção mais segura: o moderador **aprova** (`aprovado`); **só o pós-deploy publica**,
   e só o que está nos dados do commit publicado (novo = item existe; miniatura = item tem `thumb`; conflito = o catálogo
   agora tem os valores propostos). Sem payload ou com algo faltando: fica pendente e aparece no log do job. Atualizados
   `QUEM_PODE`, `private.status_transitions`, `compute_eta` (aprovado conta como janela de revisão), botões do site,
   mock do site, pipeline, documentação e testes. O job `post-deploy` foi ligado no `deploy-pages.yml`.
5. **"Precisa de informação"** — não implementado de propósito (ver Decisões): recusa `ilegivel` com nota + botão
   **Enviar de novo** (abre o envio com tipo e nome preenchidos) resolve com custo quase zero.
6. **Convenções de mapeamento unificadas** (`services/pipeline/lib/mapeamento.mjs`):
   - **C1** "Reduce Skill Cooldown/Recast N%" → só `Cooldown`; "Re-casting time N%" → `CastTime`.
   - **C2** ef canônico de arma = linhas fixas; opções `[X][N grade]` e o WD do scroll ficam na nota (como dez/2026).
   - **C3** o dedupe compara a leitura também na forma "completa" (C2 + opções [grau] + `SCROLL_WD`: +2 = 20%, +1 não
     medido). A Dark Soul Spear do pacote base deixou de ser conflito e virou duplicado. Nenhum dado foi alterado;
     os testes de cálculo continuam verdes.
7. **Retenção do Storage** — `public.storage_cleanup_candidates()` (cancelado ≥ 7 d, recusado ≥ 30 d, publicado
   ≥ 90 d; acima de 800 MB, os finais mais antigos até caber; nunca contribuição aberta) + `public.mark_images_purged()`,
   só service role. Passo `run.mjs limpar` (`scripts/cleanup-storage.mjs`) apaga pela API do Storage e marca
   `purged_at`; o sha256 fica para o dedupe. Documentado no AGENT_PROMPT (passo 4.1). Parâmetros em `app_settings`
   (admin muda) = `RETENCAO_PADRAO` do `fluxo.js` (paridade).

### Segurança — revisão focada

Corrigido nesta fase:
- **Contas descartáveis**: o provedor de e-mail estava ligado e sem confirmação no `config.jsonc` → qualquer um criava
  contas pela API pública e furava o rate limit por usuário. Desligado (o site só usa Discord/Google). No painel do
  projeto real isso também precisa ficar desligado (checklist).
- **Abuso do 1 GB**: 20 envios × 5 imagens × 2 MB = 200 MB/dia por usuário. Nova regra na policy do Storage:
  `max_images_per_day` = 30 arquivos por usuário em 24 h (`LIMITES_ENVIO.imagensPor24h`, paridade + teste).
- **Moderador aprovando o próprio envio**: barrado no trigger (admin pode).
- **check-pr**: o PR do bot podia mexer em `packages/data/lib` e `packages/data/scripts` (código que roda no CI/build).
  Agora só `packs/**`, `thumbs/<16hex>.webp`, `manifest.json`, `CHANGELOG.md` e `revisoes/*.json`. Todo `"thumb"` dos
  pacotes alterados precisa ser `thumbs/<16hex>.webp` (antes só barrava http/`//`/blob; `javascript:`/`data:`/`../`
  passavam). PR aberto pela conta do bot (`vars.CALC9D_BOT_LOGIN`) conta como PR do bot com qualquer nome de branch.
  A checagem agora roda em **todo** PR (`ci.yml`); antes só rodava quando o diff tocava dados.
- **Injeção em workflow**: `github.base_ref` era interpolado direto no `run:`; agora vai por variável de ambiente.
- **Service key no site**: o build se recusa a rodar se `CALC9D_SUPABASE_ANON_KEY` for `sb_secret_…` ou um JWT com
  `role=service_role`. Grep no repositório e em `dist/`: nenhuma chave (só nomes de variáveis e o código da biblioteca
  supabase-js).
- **XSS**: todo texto vindo do usuário, do pipeline ou da moderação passa por `esc()`; o `extrair()` só aceita números
  nos efeitos; `pr_url` só `https://github.com/`. Novo teste Playwright injeta HTML/JS em nome, notas, autor, payload
  (nome, tipo, chaves de efeito, diferenças), `status_note`, `rejection_note`, versão e `pr_url` → aparece como texto,
  nada executa.

Conferido e ok: RLS em todas as tabelas; anon só lê `app_settings`, `data_releases` e estatísticas agregadas; **anon só
executa `compute_eta`, `next_pipeline_run` e `public_stats`** (teste novo varre todas as funções de `public`); funções
`SECURITY DEFINER` só no schema `private` (não exposto); papéis vêm de `profiles.role`, nunca de metadata; Storage
privado com caminho `<uid>/<submission_id>/<arquivo>`, sem UPDATE/upsert, png/jpeg/webp ≤ 2 MB pelo próprio bucket;
pipeline confere bytes reais (assinatura + sha256); `pull_request` (não `pull_request_target`) e workflows só leitura;
job de pós-deploy só com `contents: read`; token do bot documentado como fine-grained só deste repositório,
`contents` + `pull_requests`, sem `workflows`.

## 4. Resultados dos testes (25/12/2026, nesta máquina)

| Suíte | Resultado |
|---|---|
| `npm test` | ✔ motor test3 44 · test4 175 · fluxo/ETA **20** · dados 30 · equivalência v4 18 · pipeline **71** — todos passaram |
| `npm run check:dist` | ✔ build minificado calcula igual à fonte |
| pgTAP `services/supabase/tests/local/run.sh` (Postgres 16 local) | ✔ **8 arquivos, 159 testes** (novo `07_integracao`: 31) |
| Pipeline `run.mjs --dry-run` | ✔ elmo [Mystic Sea] → novo/aguardando_revisao (payload gravado); Red Christmas Bag → duplicado; print borrado → ilegível; Dark Soul Spear → duplicado (convenção C3); validador verde; versão 1.1.0; 1 miniatura; pós-deploy simulado publica o elmo com `published_item_id`; a contribuição antiga sem payload fica pendente; limpeza simulada: 0 candidatos |
| Playwright `bash qa/run.sh` (completo) | ✔ slot · tooltip 29/29 · idiomas 27/27 · **contribuição 113/113** · **checador visual 328 estados, 0 violações** · modais 59/59 · revisão · **paridade com a v4: nenhuma diferença**. `pw_v14` deu 88/89 na rodada completa (modo "Só o total" do elixir, sem relação com esta fase) e **89/89 ao rodar de novo** → instável, não regressão |

Capturas da contribuição (aprovado na fila, Meus envios com todos os estados, 390 px em vi): `shots/contrib-*.png`
(fora do git).

## 5. Checklist do dono para ir ao ar

**Supabase**
- [ ] Criar a conta e o projeto (região `sa-east-1`). Guardar a senha do banco num gerenciador de senhas.
- [ ] `cd services/supabase && npx supabase login && npx supabase link --project-ref <ref> && npx supabase db push`
      (aplica as **6** migrações). Opcional: `npx supabase test db --linked`.
- [ ] Authentication → Providers: ligar **Discord** e **Google** (Client ID/Secret dos apps; callback
      `https://<ref>.supabase.co/auth/v1/callback`). **Desligar Email** e manter login anônimo desligado.
- [ ] Authentication → URL Configuration: Site URL = domínio do Pages; Redirect URLs = esse domínio.
- [ ] Storage: conferir buckets `submissions` (privado) e `thumbs` (público).
- [ ] Database → Advisors (Security): nada crítico.
- [ ] Entrar no site uma vez e **promover o primeiro admin** pelo SQL Editor:
      `update public.profiles set role='admin' where id=(select id from auth.users where email='<seu e-mail>');`

**GitHub**
- [ ] Criar o repositório e enviar o código (`git remote add origin … && git push -u origin main`).
- [ ] Settings → Pages → Source: **GitHub Actions**.
- [ ] Settings → Branches → proteger `main`: PR obrigatório, 1 aprovação, checks obrigatórios `ci / build-test` e
      `pipeline-checks / dados`, sem push direto, sem force-push.
- [ ] Variables (públicas): `CALC9D_SUPABASE_URL`, `CALC9D_SUPABASE_ANON_KEY` (a **publishable/anon**),
      `CALC9D_BOT_LOGIN` (login da conta/App do bot).
- [ ] Secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (job post-deploy) e, se for fazer backup,
      `SUPABASE_DB_PASSWORD`.
- [ ] Token do bot: GitHub App ou fine-grained PAT **só deste repositório**, `contents: write` + `pull_requests: write`,
      sem `workflows`/admin/secrets. Criar os rótulos `dados` e `comunidade`.

**Tarefa agendada (Claude)**
- [ ] Criar a tarefa com o texto de `services/pipeline/AGENT_PROMPT.md`, 2×/dia logo depois de 09:00 e 21:00 UTC
      (os horários precisam bater com `config.json → sla` e `app_settings`), com o checkout do repositório e os
      segredos `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GH_TOKEN` no ambiente (nunca no prompt).
- [ ] Primeira execução acompanhada: conferir o PR, o relatório e `pipeline_runs`.

**Antes de abrir para a comunidade**
- [ ] Testar o fluxo inteiro com uma conta de teste: enviar → execução → aprovar → merge → deploy → "Publicado" →
      "Abrir na calculadora".
- [ ] Decidir se guarda os prints antes da retenção (backup do bucket) — a limpeza começa na primeira execução.

## 6. Limitações conhecidas

- **Testes do banco** rodam num Postgres 16 com um *stub* de auth/storage (sem Docker). As policies do Storage foram
  testadas na tabela `storage.objects` simulada; no Supabase real vale rodar `supabase test db --linked` uma vez.
- **sha256/dimensões** declarados pelo cliente só são conferidos pelo pipeline (bytes reais), não no upload.
- **Erro de limite no upload** (5/envio, 30/24 h) chega ao site como "sem permissão" (o Storage devolve só "RLS"),
  não como "limite de imagens".
- **Conflito não aplicado** fica em `aguardando_revisao`/`aprovado` até o moderador aplicar a correção num PR ou
  recusar; o pós-deploy só lista como pendente.
- **Scroll +1**: o bônus de WD não foi medido; a forma "completa" (C3) não é calculada para armas +1 (vira conflito se
  o catálogo somar opções).
- **Mock do site** (sem Supabase configurado) não aplica o limite de 30 imagens/24 h nem o bloqueio de auto-aprovação.
- `pw_v14` (modo "Só o total" do elixir) é instável: falhou 1 vez em 2 rodadas.
- Backup automático não existe no plano Free (workflow semanal sugerido no README do backend, não criado).

## 7. Decisões tomadas

- **Publicação só pelo pós-deploy**, com verificação item a item nos dados publicados. Motivo: "publicado" nunca pode
  aparecer para algo que não está na calculadora; o merge no GitHub já é a aprovação humana, então o pipeline também
  publica direto de `aguardando_revisao` (sem obrigar o moderador a clicar duas vezes).
- **Sem estado "precisa de informação"**: exigiria upload em contribuição já analisada (mudar policies do Storage,
  trigger de imagens e o pipeline para reanalisar com prints novos) e quebraria a regra "arquivo enviado é imutável".
  A recusa `ilegivel` já traz a orientação do que reenviar, o botão "Enviar de novo" preenche o formulário e o dedupe
  por sha256 ignora prints repetidos.
- **Payload é do pipeline**: o usuário não envia mais `payload` (antes podia mandar um "pacote calc9d" de até 3 MB que
  ninguém lia — superfície de abuso sem uso).
- **status_note** em vez de `moderator_note`: o mesmo campo serve à moderação e ao pipeline (mensagem do estado atual),
  e `eta_reason` volta a ser só a explicação do ETA.
- **Migrações novas** (`20261225230000`, `20261225230100`) em vez de editar as antigas: o histórico de quem mudou o quê
  fica claro e o valor novo do enum fica isolado na própria transação.
- **Retenção**: apaga arquivo, nunca a linha (o dedupe depende do sha256); nunca toca contribuição aberta.

### Correção de dados sugerida (não aplicada — conferir no print antes)
- `packages/data/packs/base/sets.json` → `dragon_slayer.linhas[6]` = `{ "CastTime": 50, "Cooldown": 50 }`. Pela
  convenção C1, se a linha do jogo for "Reduce Skill Cooldown/Recast 50%", o correto é só `{ "Cooldown": 50 }`. Se o
  set tiver de fato duas linhas (Cooldown e Re-casting time), fica como está. Mudar altera o cálculo de quem usa o set
  completo (CastTime 50 → 0), por isso não foi feito sem o print.
