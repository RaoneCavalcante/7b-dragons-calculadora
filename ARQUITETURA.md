# Arquitetura — 7B SevenB | Dragons (calculadora 9Dragons Awaken) como site

Objetivo: a calculadora v4 (arquivo HTML único) vira um site público, estático e mobile, com dados versionados e um
fluxo em que a comunidade envia prints → agentes Claude geram a atualização → um moderador aprova → o site publica,
e quem enviou vê o estado e a previsão (ETA).

## 1. Módulos

| Módulo | Pasta | Responsabilidade | Depende de |
|---|---|---|---|
| **Motor** | `packages/engine` | `Motor3` (cálculo, refino, elixires, Chi por nível, Sealed Extension, Tela C) e `Catalogo` (validação, mescla de pacotes, estado/migração). Puro, sem DOM. API em `API.md`. | — |
| **Dados** | `packages/data` | Catálogo publicado: `manifest.json` (versão semântica), `packs/<id>/pack.json` + uma coleção por arquivo, `thumbs/<sha256-16>.webp`. Scripts: conversão da v4, validação, equivalência, versão. | engine (só nos scripts) |
| **Idiomas** | `packages/i18n` | `I18n` (`t`, `fmt`, `fmtP`, `efNome`…) + `locales/{en,pt,es,vi}.json`. Inglês é o padrão. | — |
| **Contribuições (regras)** | `packages/contrib` | Estados, transições e regra de ETA — o mesmo código no site, no backend e no pipeline. | — |
| **Web** | `apps/web` | Casca HTML/CSS (`src/index.html`, `src/styles/*`), interface (`src/ui/01…18`, script clássico), boot de dados (`src/boot`), cliente de contribuições (`src/contrib`), PWA (`public/`). | engine, data, i18n, contrib |
| **Backend** | `services/supabase` | (próxima fase) Auth, Storage dos prints, fila `contribuicoes`, RLS, Edge Functions. | contrib |
| **Pipeline** | `services/pipeline` | (próxima fase) GitHub Action agendada com os agentes: lê prints, gera pacote, valida, abre PR, recalcula ETA. | engine, data, contrib |
| **QA** | `qa/` | Playwright: visual (overflow), slot, tooltip, idiomas, modais, v14, paridade de pixels com a v4. | dist/ |
| **Build/CI** | `scripts/`, `.github/workflows` | esbuild + script Node → `dist/`; CI (build, testes, conferência do build, smoke Playwright); deploy no GitHub Pages. | tudo |

Por que a interface continua um script clássico: ela depende de funções do bloco visíveis no escopo global (é assim que
os roteiros de QA e os `onclick` internos a alcançam). Dividir em 18 arquivos concatenados mantém o comportamento
idêntico; migrar para ES modules (com exports explícitos) é a próxima etapa, por partes, com o QA de paridade como rede.

## 2. Fluxos

```mermaid
flowchart LR
  subgraph Leitura["Leitura (público, estático)"]
    U[Visitante] -->|GET| P[GitHub/Cloudflare Pages<br/>index.html · assets/*]
    P --> B[boot.js]
    B -->|no-cache| M[data/manifest.json]
    B -->|?v=hash| K[data/packs/*/*.json]
    B -. sem rede / file:// .-> S[data/snapshot.js]
    B --> APP[app.js: Catalogo.criarCatalogo + Motor3]
    APP -->|lazy| T[data/thumbs/sha.webp]
  end
  subgraph Contribuicao["Contribuição (autenticada)"]
    U2[Jogador logado] -->|prints ≤10 × 2 MB| ST[(Supabase Storage<br/>bucket privado)]
    U2 -->|insert status=recebido| DB[(Postgres<br/>submissions + RLS)]
    DB -->|estado + ETA| U2
  end
  subgraph Pipeline["Pipeline (agendado 09/21 UTC)"]
    GA[GitHub Action] -->|service role, só no Actions| DB
    GA --> AG[Agentes Claude:<br/>leitura → conciliação → pacote]
    AG --> V[npm test · dados:validar]
    V -->|PR dados/comunidade-*| PR[Pull Request]
    GA -->|recalcula posição/ETA| DB
  end
  PR -->|moderador aprova + merge| CI[deploy-pages.yml]
  CI -->|build + testes| P
  CI -->|"job post-deploy: marca publicado<br/>(só o que está nos dados publicados)"| DB
```

- **Leitura**: `index.html` → `config.js` → `core.js` (motor+catálogo+idiomas) → `boot.js` busca `manifest.json` (sem cache)
  e todos os pacotes em paralelo (URL com `?v=<hash do pacote>`, cache longo), publica os globais `PACOTE_*` e
  `CALC9D_PACOTES` e só então carrega `app.js`. Pacote novo no manifest entra na interface sem mudar código.
  Miniaturas são arquivos com hash no nome, carregadas pelo `<img>` (as das bags com `loading="lazy"`).
- **Contribuição**: login → linha em `submissions` (`recebido`) → upload privado → o usuário acompanha estado/ETA.
- **Pipeline**: ver `services/pipeline/README.md`. Saída é sempre um PR de dados; nada vai ao ar sem CI verde + aprovação.
- **Deploy**: push na `main` → `deploy-pages.yml` (build → `npm test` → `check:dist` → Pages). Cloudflare Pages serve
  o mesmo `dist/` (build command `npm run build`, output `dist`).

## 3. Pastas

```
calc9d-web/
├─ ARQUITETURA.md · README.md · package.json (workspaces) · .github/workflows/{ci,deploy-pages}.yml
├─ packages/
│  ├─ engine/   src/{catalog,engine,index}.js · API.md · test/{test3,test4}.test.mjs + shim + fixtures + legacy v2
│  ├─ data/     manifest.json · CHANGELOG.md · packs/<id>/*.json · thumbs/ · lib/{assemble.js,load-node.mjs}
│  │            scripts/{convert-legacy,check-equality,validate,bump-version,legacy}.mjs
│  ├─ i18n/     src/i18n.js · locales/*.json · scripts/convert-dict.mjs
│  └─ contrib/  src/fluxo.js · test/fluxo.test.mjs
├─ apps/web/    src/index.html · src/styles/0x-*.css · src/ui/NN-*.js (+ORDEM.json) · src/boot/{core-entry,boot}.js
│               src/contrib/contrib.js · public/{config.js, sw.js, manifest.webmanifest, assets/}
├─ services/    supabase/README.md · pipeline/README.md
├─ scripts/     build.mjs · test.mjs · check-dist.mjs
├─ qa/          common.py · run.sh · visual/ slot/ tip/ i18n/ modal/ rev/ v14/ parity/ · fixtures/
└─ tools/legacy/  scripts de porte únicos da v4 (histórico; não rodar de novo — sobrescrevem src/)
```

## 4. Versionamento dos dados
- `manifest.json → versao_dados` em **semver**: MAJOR = formato incompatível/remoção de pacote; MINOR = itens/pacotes novos;
  PATCH = correções. Cada pacote mantém sua `versao` por data. `npm run dados:versao -- minor "resumo"` sobe e abre a entrada
  no `packages/data/CHANGELOG.md`; `dados:validar` (no `npm test`) exige a entrada correspondente.
- O build grava `hash` por pacote no manifest publicado (cache-busting) e `build-info.json` com tamanhos.
- Formato do pacote = `calc9d-pacote` v3 da v4 (inalterado). Única extensão: `thumb` aceita também `…/thumbs/<hex>.<ext>`
  relativo (nunca URL externa). Builds salvas no navegador continuam válidas (mesmas chaves `calc9d_*`).

## 5. Segurança
- Leitura pública só de dados **aprovados** (o que está na `main` vira o site). Nada de banco no caminho de leitura.
- Envio exige login (Supabase Auth); prints em bucket **privado**; RLS: cada usuário vê só as suas contribuições;
  só moderadores mudam `aguardando_revisao`; o pipeline usa *service role* apenas como secret do GitHub Actions.
- Cliente sem segredos: `config.js` só tem URL e chave *anon* (pública por design). Variáveis entram no build via `vars.*`.
- Limites: 10 imagens/envio, 2 MB/imagem, PNG/JPEG/WEBP, pacote ≤ 3 MB, 10 envios/dia/usuário — conferidos no cliente
  (`contrib.js`) **e** no servidor. Miniaturas publicadas só por caminho relativo validado (sem rastreio externo).
- Todo dado novo passa por `validarPacote` + PR + revisão humana. Conteúdo HTML da interface continua escapado (`esc`).
- `packages/engine/test/fixtures/calibracao.json` tem as medições do personagem de calibração (já presentes na v4) — avaliar
  antes de tornar o repositório público.

## 6. Offline / PWA
- `sw.js` (só em https): casca com *stale-while-revalidate* (assets versionados por `?v=build`), `manifest.json` *network-first*,
  pacotes e miniaturas *cache-first* (nomes/URLs com hash = imutáveis). Instalável (`manifest.webmanifest`).
- Sem rede e sem cache, ou abrindo `dist/index.html` por `file://`: `data/snapshot.js` (mesmo conteúdo do build).
- Builds e itens do usuário ficam no `localStorage`, como na v4.

## 7. Idiomas
`packages/i18n/locales/<lang>.json` (526 chaves, en/pt/es/vi, conferidos iguais ao dicionário da v4). Termos do jogo ficam
em inglês em todos os idiomas. Hoje os 4 vão no `core.js` (~110 KB antes do gzip); próximo passo: carregar só o idioma ativo.

## 8. Testes
- **Unidade** (`npm test`): test3 (44) e test4 (175) da v4 com o corpo original, rodando contra os módulos novos e os dados
  convertidos; fluxo/ETA (10); validação dos dados (30); equivalência com a v4 (18, pula sem o legado).
- **Build** (`npm run check:dist`): `core.js` minificado + dados publicados/snapshot = fonte (catálogo e `Motor3.calcular`).
- **Navegador** (`npm run qa`): pw_visual (328 estados × 5 larguras × en/vi), pw_slot, pw_tip, pw_i18n, pw_v14, pw_modal,
  pw_rev e pw_parity (pixels idênticos à v4 em 1600/390, en/pt). CI roda o modo `--rapido`.

## 9. SLA / ETA das contribuições
Estados: `recebido → em_analise → aguardando_revisao → aprovado → publicado`, ou `recusado` (motivo obrigatório:
duplicado, ilegível, não é item, dados conflitantes, imagem imprópria, outro), ou `cancelado` (o autor desiste em
`recebido`). O moderador aprova; **só o pós-deploy publica** (depois de conferir o item nos dados que foram ao ar).
Volta permitida: `em_analise → recebido` (falha da execução) e `aguardando_revisao`/`aprovado → em_analise` (moderador
pede ajustes, com nota que o autor vê).

Regra (`packages/contrib/src/fluxo.js → estimarETA`, padrão `SLA_PADRAO`):
- pipeline roda **2×/dia (09:00 e 21:00 UTC)**, analisa até **40** por execução;
- **ETA = execução em que a contribuição será analisada** (próxima execução + ⌈posição/40⌉−1 execuções)
  **+ 48 h de janela de revisão + 1 h de publicação**;
- em `aguardando_revisao` e `aprovado`: ETA = `analisado_em` + 48 h + 1 h (nunca no passado);
- o pipeline **recalcula posição e ETA de toda a fila a cada execução**; estados finais não têm ETA.
Exemplo: enviado 25/12 10:00 UTC, 1º da fila → analisado 25/12 21:00 → previsão 27/12 22:00 UTC (19:00 Brasília).
