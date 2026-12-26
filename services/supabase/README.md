# services/supabase — backend das contribuições (Auth + Postgres + Storage)

Backend em que a comunidade envia prints de itens/equipamentos e acompanha estado e previsão (ETA). O pipeline dos
agentes (`services/pipeline`) lê a fila com a *service role*. **O catálogo do site não depende disto**: ele é estático
(GitHub/Cloudflare Pages).

Nenhuma conta ou projeto foi criado nem alterado. Tudo aqui é código versionado, e foi testado num Postgres 16 local
(veja "Testes").

```
services/supabase/
  supabase/                      ← pasta do Supabase CLI (rode os comandos a partir de services/supabase)
    config.jsonc                 ← stack local: buckets, Auth (Discord/Google via env), URLs
    migrations/
      20261225204045_core_schema.sql     tipos, tabelas, ETA, triggers (transições, rate limit, auditoria)
      20261225204047_rls_policies.sql    privilégios mínimos + RLS em todas as tabelas
      20261225204048_storage_buckets.sql buckets submissions/thumbs + policies do Storage
      20261225204049_api_views_rpcs.sql  RPCs do site, da moderação e do pipeline + estatísticas públicas
      20261225230000_estado_aprovado.sql novo valor de enum "aprovado" (arquivo separado: enum novo só é usável após commit)
      20261225230100_integracao.sql      integração site × pipeline: payload/status_note/published_item_*, transições com
                                         "aprovado", retenção do Storage, limite de imagens/24 h por usuário
    seed.sql                     ← só uma release fictícia (sem usuários e sem dados pessoais)
    tests/database/*.test.sql    ← pgTAP (`supabase test db`)
  tests/
    gen_parity.mjs               ← gera 90_parity_fluxo.test.sql a partir de packages/contrib/src/fluxo.js
    local/run.sh                 ← roda migrações + pgTAP num Postgres comum (sem Docker)
    local/build_tests.sh         ← monta os .test.sql (header de helpers + bodies/)
    local/supabase_stub.sql      ← simula auth/storage/papéis do Supabase, SÓ para o teste local
```

## 1. Modelo de dados

| Tabela | Para quê | Quem lê | Quem escreve |
|---|---|---|---|
| `profiles` | 1 por usuário do Auth (criado por trigger em `auth.users`). `display_name`, `role` (`user`/`moderator`/`admin`) | o próprio usuário; staff lê todos | o usuário muda o próprio nome; só admin/service role mudam `role` |
| `submissions` | a contribuição. `kind` (`item`/`set`/`ornament`/`epithet`/`pet`/`correction`), `game_name_guess`, `notes`, `lang`, `payload` (**campos lidos pelo pipeline**, formato `calc9d-extracao` v1, ≤ 3 MB), `status`, `status_note` (mensagem ao autor: nota do moderador ou resumo do pipeline), `queue_position`, `eta`, `eta_reason` (explicação do ETA), `rejection_reason`/`rejection_note`, `duplicate_of`, `pipeline_run_id`, `result_pack_version`, `pr_url`, `analyzed_at`, `published_at`, `published_item_id`/`published_item_name` (pós-deploy) | o autor; staff | o autor cria (sempre em `recebido`, sem payload) e cancela; staff modera (`status`, `status_note`, recusa); o pipeline grava o resto |
| `submission_images` | metadados de cada print: `storage_path`, `mime_type`, `width`, `height`, `bytes`, `sha256` (**único por contribuição**), `purged_at` (arquivo apagado pela retenção; a linha fica para o dedupe) | o autor; staff | o autor, só enquanto a contribuição está em `recebido` |
| `submission_events` | trilha de auditoria: de → para, `actor_kind` (`user`/`moderator`/`admin`/`pipeline`), `actor_id`, nota | o autor; staff | **só trigger** |
| `pipeline_runs` | execuções: início, fim, processadas, erros, versão publicada, log | staff | service role |
| `data_releases` | releases dos dados: `version`, `manifest` (json), `manifest_sha256`, `changelog` | **público** | service role |
| `app_settings` | linha única com SLA e limites (horários 09/21 UTC, capacidade 40, revisão 48 h, publicação 1 h, 5 imagens, 2 MB, 20 envios/24 h, 30 imagens/24 h, tipos MIME) e retenção (cancelado 7 d, recusado 30 d, publicado 90 d, orçamento 800 MB) | **público** | admin |
| `private.status_transitions` | quem pode mover de qual estado para qual (espelho de `QUEM_PODE`) | só funções internas | — |

Estados (`public.submission_status`) = `ESTADOS` de `packages/contrib/src/fluxo.js`:
`recebido → em_analise → aguardando_revisao → aprovado → publicado`, e também `recusado` (motivo obrigatório) e
**`cancelado`** (o próprio autor desiste enquanto está em `recebido`).

**Decisão (integração):** o moderador **aprova** (`aguardando_revisao → aprovado`); **só o pós-deploy do pipeline marca
`publicado`**, depois de conferir que o item está nos dados que acabaram de ir ao ar. O pipeline também pode publicar
direto de `aguardando_revisao`, porque o merge do PR (branch protegida) já é a aprovação humana. Moderador não aprova o
próprio envio (admin pode, para projeto de uma pessoa só).

| Transição | pipeline (service role) | moderador/admin | autor |
|---|---|---|---|
| recebido → em_analise | ✔ | | |
| recebido → recusado | ✔ | ✔ | |
| recebido → cancelado | | | ✔ (só a própria) |
| em_analise → aguardando_revisao / recebido | ✔ | | |
| em_analise → recusado | ✔ | ✔ | |
| aguardando_revisao → aprovado | | ✔ (não o próprio) | |
| aguardando_revisao → recusado / em_analise | ✔ | ✔ | |
| aguardando_revisao → publicado | ✔ (pós-deploy, item no ar) | | |
| aprovado → publicado | ✔ (pós-deploy, item no ar) | | |
| aprovado → recusado / em_analise | | ✔ | |

O trigger `private.submissions_before_update` valida cada mudança e grava `analyzed_at` (renovado a cada nova
análise), `published_at` e o novo `eta`; a `status_note` do estado anterior some na transição (a não ser que a mesma
atualização traga uma nova). O trigger `private.submissions_audit` grava o evento, com a nota (motivo da recusa ou
`status_note`).

**ETA**: `public.compute_eta(status, agora, posição, analisado_em)` aplica a mesma regra de `estimarETA`: próxima
execução + ⌈posição/40⌉−1 execuções + 48 h + 1 h; em `aguardando_revisao` conta só a janela restante; estados finais
ficam com `null`. O ETA é gravado no insert e em cada transição. O pipeline chama `recompute_queue()` em toda
execução. Um teste gerado confere 200 casos contra o `fluxo.js`.

**Rate limit**: no máximo `max_submissions_per_day` envios (padrão 20) numa janela móvel de 24 h, por usuário. Um
*advisory lock* por usuário impede que inserts simultâneos furem o limite. No Storage, além de 5 imagens por envio, no
máximo `max_images_per_day` (padrão 30) arquivos por usuário em 24 h (sem isso, 20 × 5 × 2 MB = 200 MB/dia).

**Retenção do Storage** (1 GB do plano Free): `public.storage_cleanup_candidates(p_now, p_limit)` devolve os prints que
podem sair — cancelado ≥ 7 dias, recusado ≥ 30, publicado ≥ 90 (dados e miniatura já estão no git) e, se o resto passar
de `storage_budget_bytes` (800 MB), os **finais** mais antigos até caber. Contribuição aberta nunca entra. O pipeline
apaga os arquivos pela API do Storage (não por SQL: o Supabase protege `storage.objects`) e chama
`public.mark_images_purged(paths)`. As duas funções são só da service role. A linha da imagem (sha256) fica.

## 2. Segurança (RLS e privilégios)

- RLS ligada em **todas** as tabelas. Os privilégios padrão do Supabase foram revogados (`anon`/`authenticated`) e
  concedidos de novo por coluna. Exemplos: o usuário só insere `id, kind, game_name_guess, notes, lang` (o `payload` é
  do pipeline), e só atualiza `status, notes, rejection_reason, rejection_note, duplicate_of, status_note` (os campos de
  moderação só para staff, pelo trigger). Por cima disso, os triggers barram campos
  do pipeline, notas alheias e mudanças de papel.
- `anon` só lê `app_settings`, `data_releases`, `public_stats()` e `public_stats_view`. Ele não tem nenhum acesso a
  `submissions`, `profiles` ou eventos (o banco responde *permission denied*).
- Os papéis vêm de `profiles.role` (consultado por `private.actor_kind()`), **nunca** de `user_metadata`.
  Para promover alguém: `update public.profiles set role='moderator' where id='<uuid>';` (pelo SQL Editor, ou por um
  admin logado).
- Funções `SECURITY DEFINER` ficam no schema `private`, que não é exposto pela API. As exceções em `public` são duas:
  `public_stats()`, que devolve só agregados (há teste conferindo que não aparecem ids nem nomes), e
  `recompute_queue()`, que é invoker e recusa quem não for service role.
- **Storage**
  - `submissions` é **privado**, com limite de 2 MiB e só png/jpeg/webp. Os dois limites são do bucket, aplicados
    pelo próprio Storage.
  - Caminho obrigatório: `<uid>/<submission_id>/<arquivo>`. O upload só é aceito se a contribuição for do usuário,
    estiver em `recebido` e tiver menos de 5 arquivos.
  - Sem UPDATE: não há upsert, então um arquivo enviado não muda mais.
  - Lê: o dono ou o staff. Apaga: o dono, enquanto a contribuição está em `recebido`.
  - `thumbs` é **público** para leitura e não tem nenhuma policy de escrita: só a service role (pipeline) grava.
- **Sem Edge Function** nesta fase: bucket, RLS e triggers cobrem tudo o que precisa ser garantido no servidor.
  `sha256`, `width` e `height` são declarados pelo cliente e só servem para dedupe e UX. O **pipeline confere os bytes
  reais** (sha256, dimensões, tipo) antes de usar a imagem e recusa com `dados_conflitantes` se não baterem. Se um dia
  for preciso redimensionar no envio, entra uma função `submit` (Deno).

## 3. API para o site (`supabase-js`, com chave pública)

| Chamada | Uso |
|---|---|
| `from('submissions').insert({ id?, kind, game_name_guess, notes, lang }).select().single()` | cria em `recebido`, com `queue_position`, `eta` e `eta_reason` preenchidos pelo banco |
| `storage.from('submissions').upload(\`${uid}/${id}/${n}.webp\`, blob, { upsert:false, contentType })` | sobe cada print (≤ 5) |
| `from('submission_images').insert([{ submission_id, storage_path, mime_type, width, height, bytes, sha256 }])` | metadados; sha repetido na mesma contribuição dá erro `23505` |
| `rpc('my_submissions')` | lista do usuário (estado, ETA, posição, motivo, nº de imagens, `status_note`, `analyzed_at`, `published_at`, `published_item_id`, `published_item_name`, `notes`) |
| `rpc('submission_status', { p_id })` | estado + histórico (`events`); devolve `null` se a contribuição não for do usuário |
| `rpc('cancel_submission', { p_id })` | cancela (só em `recebido`). **Use isto em vez de DELETE**, inclusive para desfazer um envio que falhou no meio |
| `rpc('moderation_queue')` / `rpc('moderate_submission', { p_id, p_status, p_reason?, p_note?, p_duplicate_of? })` | tela de moderação (só staff). A fila traz `payload`, `status_note` e inclui `aprovado`. `p_status` do moderador: `aprovado`, `em_analise` (pedir ajustes) ou `recusado`. `p_note` vira `rejection_note` na recusa e `status_note` nas outras |
| `rpc('public_stats')` ou `from('public_stats_view').select()` | contadores públicos (por estado, última release, próxima execução) |
| `from('app_settings').select().single()` | limites e SLA atuais (público) |

Erros úteis para traduzir na interface:
- `42501`: sem permissão ou transição proibida;
- `P0001` com `hint = 'rate_limit'`: limite de 24 h atingido;
- `P0001` com a mensagem "no máximo N imagens": limite de imagens;
- `23514`: tipo ou tamanho inválido, ou recusa sem motivo;
- `23505`: imagem duplicada;
- `P0002`: contribuição não encontrada.

### Contrato antigo × atual (histórico — o front já foi ajustado na integração)
A versão anterior deste README sugeria nomes em português, e `apps/web/src/contrib/api.js` foi escrito com eles. O
esquema implementado usa os nomes em inglês pedidos na especificação do backend:

| antes (`api.js` / README antigo) | agora |
|---|---|
| bucket `prints` | bucket `submissions` |
| `contribuicoes` (`estado`, `criado_em`, `motivo_recusa`, `posicao_fila`, `analisado_em`, `publicado_em`, `versao_dados_publicada`, `resumo{tipo,nome,notas}`) | `submissions` (`status`, `created_at`, `rejection_reason`, `queue_position`, `analyzed_at`, `published_at`, `result_pack_version`, `kind` + `game_name_guess` + `notes`) |
| `contribuicao_imagens` (`contribuicao_id`, `caminho_storage`, `largura`, `altura`) | `submission_images` (`submission_id`, `storage_path`, `width`, `height`, + `mime_type` obrigatório) |
| `eventos_contribuicao` | `submission_events` |
| `moderadores` (`user_id`, `papel`) | `profiles` (`id`, `role`) |
| `execucoes_pipeline` | `pipeline_runs` |
| RPC `moderar_contribuicao(p_id, p_para, p_motivo, p_nota)` | `moderate_submission(p_id, p_status, p_reason, p_note, p_duplicate_of)` |
| cancelar = `delete … eq('estado','recebido')` | `rpc('cancel_submission', { p_id })` (não há DELETE em submissions) |
| insert com `user_id` e `estado` | **não enviar** `user_id` nem `status`: o banco preenche (enviar dá *permission denied*) |
| `LIMITE_DIARIO = 10` por data local, `LIMITES.imagens = 10` | 20 envios / 24 h móveis e 5 imagens por envio (`app_settings`; ler de lá ou de `LIMITES_ENVIO` em `fluxo.js`) |

## 4. Pipeline (service role, só no GitHub Actions)
1. `update submissions set status='em_analise', pipeline_run_id=$run where id in (… status='recebido' order by created_at limit $capacidade)`.
2. Baixa os prints com `storage.from('submissions').download(path)`, confere sha256/dimensões e grava as miniaturas
   em `thumbs/<sha>.webp`.
3. Duplicado/ilegível: `status='recusado', rejection_reason=…, rejection_note=…, duplicate_of=…`. Sucesso:
   `status='aguardando_revisao', pr_url=…, result_pack_version=…, status_note=…, payload=…`. Falha da execução:
   `status='recebido'`.
4. `select recompute_queue();` → reordena posições e ETAs.
5. Depois do merge e do deploy (job `post-deploy` do `deploy-pages.yml`): para cada contribuição em
   `aguardando_revisao`/`aprovado` cujo item está nos dados publicados: `status='publicado', published_item_id=…,
   published_item_name=…, result_pack_version=…`.
6. Passo `limpar`: `storage_cleanup_candidates()` → DELETE na API do Storage → `mark_images_purged()`.

## 5. Como criar o projeto (dono do projeto)
Pré-requisitos: [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) (`npx supabase`
serve) e, para rodar localmente, Docker.

```bash
cd services/supabase
npx supabase login                        # ou SUPABASE_ACCESS_TOKEN com um token escopado só para este projeto
npx supabase link --project-ref <ref>     # o <ref> aparece na URL do painel
npx supabase db push                      # aplica as 4 migrações
npx supabase test db --linked             # opcional: roda os testes pgTAP no projeto (tudo em transação + rollback)
```
Desenvolvimento local (com Docker): `npx supabase start`, depois `npx supabase db reset` (migrações + seed), depois
`npx supabase test db`.

### Auth (Discord e Google)
- **Discord**:
  1. Em discord.com/developers, crie o app → OAuth2.
  2. Redirect: `https://<ref>.supabase.co/auth/v1/callback`.
  3. No Supabase: Authentication → Providers → Discord, cole o Client ID e o Secret.
- **Google**:
  1. No Google Cloud Console, vá em APIs & Services → Credentials → OAuth client ID (Web).
  2. Authorized redirect URI: o mesmo callback do Discord. Configure a tela de consentimento (escopos email e profile).
  3. No Supabase: Providers → Google.
- Authentication → URL Configuration:
  - **Site URL**: o domínio público do site (ex.: `https://calc9d.pages.dev`).
  - **Redirect URLs**: esse domínio + `http://localhost:5173` para desenvolvimento.
- Login anônimo: **desligado**.
- Localmente, os segredos ficam em `supabase/.env` (fora do git) com estas variáveis:
  - `SUPABASE_AUTH_EXTERNAL_DISCORD_CLIENT_ID` e `…_SECRET`;
  - `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` e `…_SECRET`.

### Configuração que o site precisa (pública)
Só duas variáveis, no build do Pages (`vars.CALC9D_SUPABASE_URL` / `vars.CALC9D_SUPABASE_ANON_KEY` →
`CALC9D_CONFIG.contrib`):
- `supabaseUrl` = `https://<ref>.supabase.co`
- `supabaseAnonKey` = a chave **publishable** (`sb_publishable_…`) ou a *anon* legada.

**Nunca** coloque a `service_role`/secret key no site, em `config.js` ou em `dist/`. Ela vai só em GitHub Actions
secrets (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`), para o pipeline.

### Backup
- O plano Free **não tem backup automático**.
- Banco: um workflow semanal (cron) com `npx supabase db dump --linked -f backup.sql` e `--data-only`, guardando o
  resultado como artifact privado ou em outro storage. Para isso precisa do secret `SUPABASE_DB_PASSWORD`.
- Prints: `supabase storage` ou um script com a service role que baixa `submissions/`. A retenção (seção 1) apaga os
  prints finais antigos automaticamente; se quiser guardá-los, faça o backup antes de ligar a tarefa agendada.
- Os dados publicados (catálogo) já ficam versionados no git, em `packages/data`.

### Custos (plano Free, conferido em supabase.com/pricing em dez/2026)
- **Limites do plano**: 500 MB de banco, 1 GB de arquivos, 5 GB de egress, 50 mil usuários ativos por mês,
  500 mil invocações de Edge Functions e 2 projetos ativos.
- **Projeto pausa após 1 semana sem uso.** O pipeline roda 2×/dia e acessa o banco, o que mantém o projeto ativo.
- **Estimativa**: um print webp de cerca de 300 KB dá umas 3.000 imagens em 1 GB. Ao chegar perto disso, apague os
  prints antigos já publicados ou recusados (as miniaturas ficam em `thumbs`), ou passe para o Pro (US$ 25/mês, com
  backup diário guardado por 7 dias).

### Checklist do dono (o que precisa ser clicado/feito por você)
- [ ] Criar a conta e o projeto no Supabase. Região: `sa-east-1` (São Paulo). Guarde a senha do banco num
      gerenciador de senhas.
- [ ] `supabase link` + `supabase db push` (seção 5).
- [ ] Authentication → Providers: ligar Discord e Google com os Client IDs/Secrets dos apps que você criar lá.
- [ ] Authentication → URL Configuration: Site URL e Redirect URLs do domínio do site.
- [ ] Conferir em Storage que os buckets `submissions` (privado) e `thumbs` (público) foram criados.
- [ ] Entrar no site uma vez e promover a própria conta:
      `update public.profiles set role='admin' where id=(select id from auth.users where email='<seu e-mail>');`
- [ ] GitHub → Settings:
  - Variables: `CALC9D_SUPABASE_URL` e `CALC9D_SUPABASE_ANON_KEY` (públicas).
  - Secrets: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` e `SUPABASE_DB_PASSWORD` (backup).
- [ ] Rodar o Security Advisor do painel (Database → Advisors) e conferir que não aparece nada crítico.

## 6. Testes
- **Com Supabase CLI + Docker**: `npx supabase start && npx supabase test db`.
- **Sem Docker** (o que foi rodado nesta fase): `services/supabase/tests/local/run.sh`. Ele cria um Postgres 16
  temporário, aplica o stub de auth/storage/papéis, as 4 migrações e o seed, e roda o pgTAP com `pg_prove`.
  Precisa de `postgresql-16`, `postgresql-16-pgtap` e `pg_prove`.
- **Arquivos de teste**:
  - `01_schema`: RLS em tudo, enums = `fluxo.js`, buckets e privilégios.
  - `02_rls`: anon, usuário A × B, moderador, Storage.
  - `03_transitions`: usuário, moderador, pipeline e auditoria.
  - `04_rate_limit`
  - `05_eta`: casos fixos, insert e `recompute_queue`.
  - `06_api`: RPCs e estatísticas públicas.
  - `07_integracao`: payload só do pipeline, `status_note` (pedir ajustes/aprovar), `my_submissions` com o item
    publicado, `aprovado` → `publicado` só pelo pipeline, retenção do Storage e limite de imagens/24 h.
  - `90_parity_fluxo`: transições, limites e 200 ETAs contra o `fluxo.js`.
- Mudou o `fluxo.js` ou algum body de teste? Rode `tests/local/build_tests.sh`, que regera os arquivos, e depois
  `run.sh`.
