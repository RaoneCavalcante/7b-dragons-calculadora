# apps/web — o site

- `src/index.html` — marcação (o build injeta CSS, manifest PWA e scripts nos marcadores `<!--HEAD-->`/`<!--SCRIPTS-->`).
- `src/styles/` — CSS da v4 em 8 arquivos, concatenados na ordem de `ORDEM.json` (cascata idêntica).
- `src/ui/` — interface da v4 em 18 partes, concatenadas na ordem de `ORDEM.json` **dentro de um bloco `{ }`** num script
  clássico (`dist/assets/app.js`). Não são módulos: as partes compartilham escopo. Mantenha cada parte começando e
  terminando em instrução de nível superior.
- `src/boot/core-entry.js` — motor, catálogo, idiomas e contribuições como globais (`dist/assets/core.js`).
- `src/boot/boot.js` — carrega `data/manifest.json` e os pacotes, cai no `data/snapshot.js` sem rede, depois carrega a interface.
- `src/contrib/` — cliente de contribuições (global `Calc9dContrib` no core.js): `contrib.js` (limites = `LIMITES_ENVIO` do fluxo.js),
  `api.js` (adaptador: **mock** no localStorage quando `config.js` não tem Supabase; **Supabase** pelo contrato de
  `services/supabase/README.md` quando tem), `imagens.js` (sha256, redução ≤1600 px/≤2 MiB em WEBP, miniaturas),
  `supabase-entry.js` (supabase-js empacotado em `assets/supabase.js`, baixado só quando configurado).
- `src/ui/19-contribuir.js` — "Enviar itens": login, prints (colar/arrastar/galeria/câmera), recibo com previsão, Meus envios,
  fila do moderador. `src/ui/20-pwa.js` — aviso offline, "dados novos/versão nova — recarregar", instalar app.
  Modo demonstração: `localStorage.calc9d_contrib_mock_papel = "moderator"` mostra a fila de revisão (e "simular análise").
- `public/` — `config.js` (configuração pública), `sw.js` (casca versionada, SW novo espera o "Recarregar"), `manifest.webmanifest`, logo e ícones.
