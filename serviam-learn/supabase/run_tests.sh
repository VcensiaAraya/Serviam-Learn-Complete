#!/usr/bin/env bash
# DEV ONLY: applies mock + migrations to a throwaway local Postgres DB and runs the RLS test suite.
set -e
D="$(cd "$(dirname "$0")" && pwd)"
DB=${1:-serviam_test}

if [ "$(id -u)" = "0" ]; then
  (pg_ctlcluster 16 main status >/dev/null 2>&1 || pg_ctlcluster 16 main start; sleep 2) 2>/dev/null
  psqlp() { su postgres -c "psql -q -v ON_ERROR_STOP=1 $*"; }
else
  PG=/usr/lib/postgresql/16/bin
  if [ ! -d /tmp/pgdata ]; then
    "$PG/initdb" -D /tmp/pgdata -U postgres --auth-local=trust --auth-host=trust --no-instructions >/dev/null
    printf "unix_socket_directories = '/tmp'\nlisten_addresses = '127.0.0.1'\nport = 5432\n" >> /tmp/pgdata/postgresql.conf
  fi
  "$PG/pg_ctl" -D /tmp/pgdata -l /tmp/pg.log status >/dev/null 2>&1 || "$PG/pg_ctl" -D /tmp/pgdata -l /tmp/pg.log start >/dev/null
  psqlp() { psql -h 127.0.0.1 -U postgres -q -v ON_ERROR_STOP=1 "$@"; }
fi

psqlp -c "drop database if exists $DB" -c "create database $DB" 2>/dev/null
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
  tests/99_rls_tests.sql; do
  psqlp -d "$DB" -f "$D/$f"
done
