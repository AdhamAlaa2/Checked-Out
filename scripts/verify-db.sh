#!/usr/bin/env bash
# Apply all migrations + seed to a scratch Postgres database and run the
# end-to-end workflow test. Uses standard libpq env vars (PGHOST, PGPORT, PGUSER).
#   PGHOST=localhost PGUSER=postgres scripts/verify-db.sh
set -euo pipefail
DB="checked_out_verify_$$"
cd "$(dirname "$0")/.."
psql -d postgres -qc "create database $DB"
trap 'psql -d postgres -qc "drop database if exists $DB with (force)"' EXIT
run() { psql -d "$DB" -q -v ON_ERROR_STOP=1 "$@"; }
run -f supabase/tests/00_supabase_stubs.sql
run -c "alter database $DB set search_path = public, extensions"
for f in supabase/migrations/*.sql supabase/seed.sql; do
  echo "applying $f"
  run -f "$f"
done
psql -d "$DB" -v ON_ERROR_STOP=1 -P pager=off -f supabase/tests/10_end_to_end.sql | grep -v -E "^\s*$|^-+$|^\(1 row\)|^ [a-z_]+ $|^ *$" 
