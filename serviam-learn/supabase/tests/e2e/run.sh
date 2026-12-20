#!/usr/bin/env bash
# DEV ONLY: end-to-end test of the Next.js app against real PostgREST + real migrations (mock auth & storage gateway enforcing real Postgres RLS).
# Needs: local PostgreSQL 16, PostgREST binary, and `npm install`.
set -uo pipefail
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"; cd "$ROOT"
PGRST_BIN="${POSTGREST_BIN:-$ROOT/.tools/postgrest}"
if [ ! -x "$PGRST_BIN" ]; then
  mkdir -p "$ROOT/.tools" && curl -sL -o /tmp/pgrst.tar.xz https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz \
    && tar xJf /tmp/pgrst.tar.xz -C "$ROOT/.tools" && PGRST_BIN="$ROOT/.tools/postgrest"
fi

DB=serviam_e2e; SECRET="e2e-secret-e2e-secret-e2e-secret-1234"; PIDS=()
cleanup() { for p in "${PIDS[@]:-}"; do kill "$p" 2>/dev/null; done; pkill -f "next-server.*3100|next start -p 3100" 2>/dev/null || true; }; trap cleanup EXIT
pkill -f "next-server|next start -p 3100|mock-auth.mjs|postgrest /tmp/pgrst.conf" 2>/dev/null || true
sleep 0.5

if [ "$(id -u)" = "0" ]; then
  (pg_ctlcluster 16 main status >/dev/null 2>&1 || pg_ctlcluster 16 main start; sleep 2) 2>/dev/null
  psqlp() { su postgres -c "psql -q -v ON_ERROR_STOP=1 $*"; }
  psql_stdin() { su postgres -c "psql -q -d $DB"; }
else
  PG=/usr/lib/postgresql/16/bin
  if [ ! -d /tmp/pgdata ]; then
    "$PG/initdb" -D /tmp/pgdata -U postgres --auth-local=trust --auth-host=trust --no-instructions >/dev/null
    printf "unix_socket_directories = '/tmp'\nlisten_addresses = '127.0.0.1'\nport = 5432\n" >> /tmp/pgdata/postgresql.conf
  fi
  "$PG/pg_ctl" -D /tmp/pgdata -l /tmp/pg.log status >/dev/null 2>&1 || "$PG/pg_ctl" -D /tmp/pgdata -l /tmp/pg.log start >/dev/null
  psqlp() { psql -h 127.0.0.1 -U postgres -q -v ON_ERROR_STOP=1 "$@"; }
  psql_stdin() { psql -h 127.0.0.1 -U postgres -q -d "$DB"; }
fi

psqlp -c "drop database if exists $DB" -c "create database $DB" >/dev/null 2>&1
for f in tests/00_mock_supabase.sql \
  migrations/0001_schema.sql \
  migrations/0002_functions.sql \
  migrations/0003_rls.sql \
  migrations/0004_storage.sql \
  migrations/0005_phase2_security_fixes.sql \
  migrations/0006_phase4_classroom_attendance.sql \
  migrations/0007_phase5_karya_content.sql \
  migrations/0008_karya_quiz_key_data.sql \
  migrations/0009_complete_lms.sql \
  tests/e2e/fixture.sql; do
  psqlp -d "$DB" -f "$ROOT/supabase/$f" >/dev/null 2>/tmp/e2e_sql.log || { echo "SQL failed: $f"; cat /tmp/e2e_sql.log; exit 2; }
done
psql_stdin >/dev/null <<SQL
do \$\$ begin if not exists (select 1 from pg_roles where rolname='authenticator') then create role authenticator login noinherit password 'pgrst'; end if; end \$\$;
grant anon, authenticated to authenticator; grant usage on schema public to anon;
alter role postgres password 'pgpass';
SQL
cat > /tmp/pgrst.conf <<CONF
db-uri = "postgres://authenticator:pgrst@127.0.0.1:5432/$DB"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "$SECRET"
server-host = "127.0.0.1"
server-port = 3001
CONF
"$PGRST_BIN" /tmp/pgrst.conf >/tmp/pgrst.log 2>&1 & PIDS+=($!)
export JWT_SECRET="$SECRET" DATABASE_URL="postgres://postgres:pgpass@127.0.0.1:5432/$DB"
node supabase/tests/e2e/mock-auth.mjs >/tmp/mockauth.log 2>&1 & PIDS+=($!)
ANON_KEY=$(node -e "
const c=require('crypto'),b=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const h=b({alg:'HS256',typ:'JWT'}),p=b({role:'anon',iss:'e2e',exp:4102444800});
console.log(h+'.'+p+'.'+c.createHmac('sha256','$SECRET').update(h+'.'+p).digest('base64url'))")
export NEXT_PUBLIC_SUPABASE_URL="http://127.0.0.1:54321" NEXT_PUBLIC_SUPABASE_ANON_KEY="$ANON_KEY" NEXT_DIST_DIR=.next-e2e NEXT_TELEMETRY_DISABLED=1
echo "building app for e2e…"; rm -rf .next-e2e && ./node_modules/.bin/next build >/tmp/e2e_build.log 2>&1 || { tail -25 /tmp/e2e_build.log; exit 2; }
./node_modules/.bin/next start -p 3100 >/tmp/e2e_next.log 2>&1 & PIDS+=($!)
for i in $(seq 1 40); do curl -s -o /dev/null http://127.0.0.1:3100/login && curl -s -o /dev/null http://127.0.0.1:3001/ && break; sleep 0.5; done
APP_URL=http://127.0.0.1:3100 API_URL=http://127.0.0.1:54321 ANON_KEY="$ANON_KEY" node supabase/tests/e2e/e2e.test.mjs
RC=$?
APP_URL=http://127.0.0.1:3100 API_URL=http://127.0.0.1:54321 ANON_KEY="$ANON_KEY" node supabase/tests/e2e/e2e.phase4.test.mjs; RC4=$?; [ $RC4 -ne 0 ] && RC=$RC4
node scripts/verify-karya.mjs | tail -3; [ ${PIPESTATUS[0]} -ne 0 ] && RC=1
APP_URL=http://127.0.0.1:3100 API_URL=http://127.0.0.1:54321 ANON_KEY="$ANON_KEY" node supabase/tests/e2e/e2e.phase5.test.mjs; RC5=$?; [ $RC5 -ne 0 ] && RC=$RC5
APP_URL=http://127.0.0.1:3100 API_URL=http://127.0.0.1:54321 ANON_KEY="$ANON_KEY" node supabase/tests/e2e/e2e.phase6_8.test.mjs; RC6=$?; [ $RC6 -ne 0 ] && RC=$RC6
if [ -n "${E2E_AFTER:-}" ]; then APP_URL=http://127.0.0.1:3100 eval "$E2E_AFTER"; fi
[ $RC -ne 0 ] && { echo "--- app log"; tail -20 /tmp/e2e_next.log; echo "--- pgrst log"; tail -10 /tmp/pgrst.log; echo "--- mockauth log"; tail -10 /tmp/mockauth.log; }
exit $RC
