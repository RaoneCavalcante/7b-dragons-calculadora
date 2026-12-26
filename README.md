# 7B SevenB | Dragons — calculadora de atributos do 9Dragons Awaken (site)

Versão modular e publicável da calculadora v4: motor de cálculo, catálogo de itens versionado, 4 idiomas
(en/pt/es/vi), interface igual à v4 (desktop e celular) e base pronta para receber prints da comunidade.
Arquitetura, fluxos, segurança e regra de ETA: **[ARQUITETURA.md](ARQUITETURA.md)**.
Estado da entrega, resultados dos testes e checklist para ir ao ar: **[ENTREGA.md](ENTREGA.md)**.

## Requisitos
- Node.js ≥ 20.10 (testado no 22) e npm
- Para o QA no navegador: Python 3 + `pip install playwright pillow` + `python -m playwright install chromium`
  (ou Google Chrome em `/usr/bin/google-chrome`; outro caminho: `CALC9D_CHROME=...`)

## Começar
```bash
npm install          # só o esbuild
npm run build        # gera dist/ (site estático completo)
npm test             # testes de unidade: motor (test3/test4), fluxo/ETA, validação e equivalência dos dados
npm run check:dist   # confere que o build (núcleo minificado + dados publicados) calcula igual à fonte
npm run serve        # abre em http://127.0.0.1:8765  (dist/index.html por file:// também funciona, com o retrato embutido)
```

## Testar no navegador
```bash
npm run qa                 # slot, tooltip, idiomas, checador visual completo, v14, modais, revisão e paridade com a v4
bash qa/run.sh --rapido    # o que a CI roda (visual só em 1600/en e 390/en)
python3 qa/visual/pw_visual.py --only 390 --lang vi --shots   # uma largura/idioma, com capturas em qa/out/
```
Os roteiros sobem sozinhos um servidor local para `dist/` (porta 8765) e bloqueiam qualquer outra rede.
`CALC9D_URL=https://…/index.html` testa um deploy de preview. `qa/parity/pw_parity.py` compara pixel a pixel com o HTML
da v4 (`CALC9D_V4=...`; pula se não existir).

## Onde fica cada coisa
| Quero mudar… | Arquivo |
|---|---|
| uma regra de cálculo | `packages/engine/src/engine.js` (+ teste em `packages/engine/test/`) |
| validação / formato de pacote | `packages/engine/src/catalog.js` e `packages/engine/API.md` |
| itens, sets, ornamentos, epithets, pets | `packages/data/packs/<pacote>/*.json` |
| textos da interface | `packages/i18n/locales/<lang>.json` (mesma chave nos 4) |
| visual | `apps/web/src/styles/0x-*.css` |
| comportamento da interface | `apps/web/src/ui/NN-*.js` (ordem em `ORDEM.json`; é um único script clássico) |
| regra de estados/ETA das contribuições | `packages/contrib/src/fluxo.js` |

## Adicionar ou corrigir dados
1. **Item em pacote existente**: edite `packages/data/packs/<id>/items.json` (formato `calc9d-pacote`, ver `API.md`).
   Miniatura: salve o webp em `packages/data/thumbs/<sha256-16>.webp` (nome = 16 primeiros hex do SHA-256 do arquivo) e use
   `"thumb": "thumbs/<sha>.webp"`.
2. **Pacote novo** (evento, mês da comunidade): crie `packages/data/packs/<novo-id>/pack.json` com o cabeçalho
   (`formato`, `versao_formato: 3`, `id`, `nome`, `versao`, `depende: ["base"]`) e, no lugar de cada coleção,
   `{ "$arquivo": "items.json" }`; acrescente a entrada em `packages/data/manifest.json` (`id`, `global` único
   `PACOTE_…`, `versao`, `meta`, `arquivos`). A interface carrega todos os pacotes do manifest, na ordem dele.
3. `npm run dados:versao -- minor "Itens do evento X"` (ou `patch` para correções) → sobe a versão e abre o CHANGELOG.
4. `npm test` (inclui `dados:validar`: validador do motor, arquivos, miniaturas, CHANGELOG) e `npm run build`.

## Publicar (release)
1. Branch → PR → CI verde (`.github/workflows/ci.yml`).
2. Merge na `main` → `deploy-pages.yml` faz build, testes, `check:dist` e publica `dist/` no GitHub Pages
   (Settings → Pages → Source: *GitHub Actions*). Cloudflare Pages: build `npm run build`, saída `dist`.
3. Configuração pública opcional (não são segredos, vão para `config.js`): variáveis do repositório
   `CALC9D_SUPABASE_URL` e `CALC9D_SUPABASE_ANON_KEY`. Segredos (service role, API da Anthropic) só em *secrets* do Actions,
   usados pelo pipeline — nunca no site.
4. Versão do código em `package.json`; versão dos dados em `packages/data/manifest.json` + `CHANGELOG.md`.

## Origem
Convertido de `calc9d/src/v3` (v4 em arquivo único) por `tools/legacy/*` e `packages/data/scripts/convert-legacy.mjs`.
`npm run dados:igualdade` prova que o catálogo e os cálculos são idênticos aos da v4 (quando o legado está disponível).
