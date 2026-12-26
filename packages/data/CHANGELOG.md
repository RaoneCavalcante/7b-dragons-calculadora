# Changelog dos dados (catálogo)

Versão semântica do catálogo publicado (`manifest.json → versao_dados`), independente da versão do código:

- **MAJOR** — muda o formato dos arquivos/pacotes (o site antigo não leria mais) ou remove pacotes.
- **MINOR** — entra pacote novo ou itens/sets/ornamentos/epithets/pets novos.
- **PATCH** — correções de valores, nomes, miniaturas ou traduções de dados existentes.

Cada pacote mantém também a sua própria `versao` (data, ex. `2026.12.25`). Use `npm run dados:versao -- <major|minor|patch> "resumo"`.

## 1.0.0 — 2026-12-25
- Catálogo da calculadora v4 convertido para o layout do site (pacotes em JSON por coleção, miniaturas em arquivos com hash).
- Pacotes: base 2026.12.22 · pesquisa-2026-12 2026.12.23 · miniaturas-jogo 2026.12.23b · historico-2021-2026 2026.12.23 · historico-2015-2020 2026.12.23 · novos-dez2026 2026.12.23 · orn-extra-dez2026 2026.12.25 · enku-2026-12 2026.12.25.
- 281 itens, 83 sets, 6 ornamentos, 147 epithets, 21 pets; 250 miniaturas. Conteúdo idêntico ao da v4 (`check-equality.mjs`).
