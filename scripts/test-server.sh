#!/usr/bin/env bash
# Spustí dočasný PostgreSQL, nahraje migrace ze supabase/migrations a pustí serverové testy.
# Použití:  ./scripts/test-server.sh
# Potřebuje lokálně nainstalovaný PostgreSQL 15+ (initdb, pg_ctl, psql) a Node.js.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PGBIN="${PGBIN:-$(dirname "$(command -v initdb 2>/dev/null || ls -d /usr/lib/postgresql/*/bin/initdb | tail -1)")}"
PORT="${GG_TEST_PORT:-54329}"
TMP="$(mktemp -d)"
chmod 777 "$TMP"

# initdb nejde spustit jako root → použij uživatele postgres, pokud existuje
RUN=()
if [ "$(id -u)" = "0" ]; then
  RUN=(runuser -u postgres --)
fi

"${RUN[@]}" "$PGBIN/initdb" -D "$TMP/data" -U postgres -A trust -E UTF8 --locale=C.UTF-8 >/dev/null
"${RUN[@]}" "$PGBIN/pg_ctl" -D "$TMP/data" -l "$TMP/pg.log" -w \
  -o "-p $PORT -k $TMP -c listen_addresses='' -c fsync=off" start >/dev/null

cleanup() {
  "${RUN[@]}" "$PGBIN/pg_ctl" -D "$TMP/data" stop -m fast >/dev/null 2>&1 || true
  rm -rf "$TMP"
}
trap cleanup EXIT

PSQL=(psql -h "$TMP" -p "$PORT" -U postgres -d postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -f "$ROOT/supabase/tests/supabase_stubs.sql"
for f in "$ROOT"/supabase/migrations/*.sql; do
  echo "→ migrace $(basename "$f")"
  "${PSQL[@]}" -f "$f"
done

cd "$ROOT/app"
GG_TEST_DB_HOST="$TMP" GG_TEST_DB_PORT="$PORT" npx vitest run -c vitest.server.config.mts "$@"
