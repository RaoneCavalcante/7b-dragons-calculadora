#!/usr/bin/env bash
# Roda migrações + testes pgTAP do calc9d num Postgres local descartável (sem Docker, sem Supabase CLI).
# Requisitos: postgresql-16 (ou 15/17) + postgresql-16-pgtap + pg_prove (libtap-parser-sourcehandler-pgtap-perl).
#   sudo apt-get install -y postgresql-16 postgresql-16-pgtap libtap-parser-sourcehandler-pgtap-perl
# Uso: services/supabase/tests/local/run.sh            (cria cluster temporário, roda tudo, apaga)
#      KEEP=1 services/supabase/tests/local/run.sh     (mantém o cluster no fim para inspecionar)
# Com o Supabase CLI + Docker, o equivalente oficial é:  cd services/supabase && supabase start && supabase test db
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
SB="$(cd "$HERE/../../supabase" && pwd)"
PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
PORT="${PORT:-55432}"
WORK="$(mktemp -d /tmp/calc9d-pg.XXXXXX)"
RUNAS=(); [ "$(id -u)" = 0 ] && { chown postgres "$WORK"; RUNAS=(runuser -u postgres --); }
# os arquivos precisam ser legíveis pelo usuário postgres
cp -r "$SB/migrations" "$SB/tests" "$SB/seed.sql" "$HERE/supabase_stub.sql" "$WORK/"; chmod -R a+rX "$WORK"

cleanup() { "${RUNAS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -m fast stop >/dev/null 2>&1 || true; [ -n "${KEEP:-}" ] || rm -rf "$WORK"; }
trap cleanup EXIT

"${RUNAS[@]}" "$PGBIN/initdb" -D "$WORK/data" -U postgres -A trust --locale=C.UTF-8 >/dev/null
"${RUNAS[@]}" "$PGBIN/pg_ctl" -D "$WORK/data" -o "-p $PORT -k $WORK -c listen_addresses=''" -l "$WORK/pg.log" -w start >/dev/null
export PGHOST="$WORK" PGPORT="$PORT" PGUSER=postgres PGDATABASE=postgres
PSQL=("${RUNAS[@]}" env PGHOST="$WORK" PGPORT="$PORT" "$PGBIN/psql" -U postgres -d postgres -v ON_ERROR_STOP=1 -q -X)

echo "== stub Supabase (papéis, auth, storage)"; "${PSQL[@]}" -f "$WORK/supabase_stub.sql"
for f in "$WORK"/migrations/*.sql; do echo "== migração $(basename "$f")"; "${PSQL[@]}" -f "$f"; done
echo "== seed.sql"; "${PSQL[@]}" -f "$WORK/seed.sql"
"${PSQL[@]}" -c "create extension if not exists pgtap with schema extensions;"
echo "== testes pgTAP"
"${RUNAS[@]}" env PGHOST="$WORK" PGPORT="$PORT" pg_prove -U postgres -d postgres --ext .sql -r "$WORK/tests"
