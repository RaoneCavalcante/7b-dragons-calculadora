#!/usr/bin/env bash
# Monta supabase/tests/database/NN_*.test.sql = _header.sql (helpers de login/papéis) + bodies/NN_*.sql,
# e regenera o teste de paridade com fluxo.js. Rodar depois de editar um body ou o header.
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"; OUT="$HERE/../../supabase/tests/database"
for f in "$HERE"/bodies/*.sql; do b="$(basename "$f" .sql)"; { echo "-- GERADO por tests/local/build_tests.sh (header + bodies/$b.sql) — edite o body."; cat "$HERE/_header.sql" "$f"; } > "$OUT/$b.test.sql"; done
node "$HERE/../gen_parity.mjs"
