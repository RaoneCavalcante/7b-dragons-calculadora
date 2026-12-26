# tools/legacy — porte único da v4 (dez/2026)

Registro de como o código saiu de `calc9d/src/v3`. **Não rode de novo** depois de editar `packages/` ou `apps/web/src/`:
eles sobrescrevem os arquivos portados.
- `port-engine.mjs` — catalog.js / engine3.js / i18n4.js → ES modules (+ miniatura por arquivo).
- `port-tests.mjs` — test3.js / test4.js → `packages/engine/test/*.test.mjs` (corpo original + shim de require).
- `split-web.mjs` — template4.html → index.html + 8 CSS; app4.js → 18 partes (confere concatenação = original).
Conversão de dados (repetível): `packages/data/scripts/convert-legacy.mjs`; dicionário: `packages/i18n/scripts/convert-dict.mjs`.
