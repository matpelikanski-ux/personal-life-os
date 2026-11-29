#!/usr/bin/env bash
# Uruchamia migracje na czystej bazie PostgreSQL i testy RLS/synchronizacji.
# Wymaga zmiennej PGURL do serwera, na którym można tworzyć bazy (np. postgres://postgres@localhost:5432/postgres).
set -euo pipefail
: "${PGURL:?Ustaw PGURL}"
DB="lifeos_test_$$"
psql "$PGURL" -qc "create database $DB"
trap 'psql "$PGURL" -qc "drop database if exists $DB with (force)"' EXIT
TEST_URL="${PGURL%/*}/$DB"
psql "$TEST_URL" -q -v ON_ERROR_STOP=1 -f supabase/tests/00_stub_supabase.sql
for f in supabase/migrations/*.sql; do psql "$TEST_URL" -q -v ON_ERROR_STOP=1 -f "$f"; done
psql "$TEST_URL" -q -v ON_ERROR_STOP=1 -f supabase/tests/10_rls_and_sync.sql
