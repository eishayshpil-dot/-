#!/usr/bin/env bash
# Local Supabase-compatible stack without Docker: Postgres 16 + GoTrue + PostgREST + gateway.
# Usage: scripts/dev-stack/start.sh [--reset]
set -euo pipefail
cd "$(dirname "$0")/../.."
ROOT=$(pwd)
BIN=${STACK_BIN:-$ROOT/.stack/bin}
LOG=$ROOT/.stack/logs
mkdir -p "$BIN" "$LOG"
JWT_SECRET=${JWT_SECRET:-super-secret-jwt-token-with-at-least-32-characters-long}
DB=petach
PSQL="psql -v ON_ERROR_STOP=1 -q postgres://postgres:postgres@localhost:5432"

if [ ! -x "$BIN/postgrest" ]; then
  curl -sSL https://github.com/PostgREST/postgrest/releases/download/v12.2.3/postgrest-v12.2.3-linux-static-x64.tar.xz | tar xJ -C "$BIN"
fi
if [ ! -x "$BIN/auth" ]; then
  mkdir -p "$BIN/authpkg"
  curl -sSL https://github.com/supabase/auth/releases/download/v2.164.0/auth-v2.164.0-x86.tar.gz | tar xz -C "$BIN/authpkg"
  ln -sf "$BIN/authpkg/auth" "$BIN/auth"
fi

pg_lsclusters | grep -q online || pg_ctlcluster 16 main start
sleep 1
pkill -f "$BIN/postgrest" 2>/dev/null || true
pkill -f "$BIN/auth" 2>/dev/null || true
pkill -f "scripts/dev-stack/proxy.mjs" 2>/dev/null || true
pkill -f "scripts/dev-stack/smtp-sink.mjs" 2>/dev/null || true
nohup node scripts/dev-stack/smtp-sink.mjs > "$LOG/smtp.log" 2>&1 &

if [ "${1:-}" = "--reset" ]; then
  $PSQL/postgres -c "drop database if exists $DB with (force);"
fi
if ! $PSQL/postgres -tAc "select 1 from pg_database where datname='$DB'" | grep -q 1; then
  $PSQL/postgres -c "create database $DB;"
  FRESH=1
fi
$PSQL/$DB -f scripts/dev-stack/shim.sql

export GOTRUE_API_HOST=127.0.0.1 PORT=9999 API_EXTERNAL_URL=http://localhost:54321/auth/v1
export GOTRUE_DB_DRIVER=postgres DATABASE_URL="postgres://supabase_auth_admin:postgres@localhost:5432/$DB?search_path=auth"
export GOTRUE_SITE_URL=http://localhost:3000 GOTRUE_URI_ALLOW_LIST="http://localhost:3000/**"
export GOTRUE_JWT_SECRET=$JWT_SECRET GOTRUE_JWT_EXP=3600 GOTRUE_JWT_AUD=authenticated
export GOTRUE_JWT_DEFAULT_GROUP_NAME=authenticated GOTRUE_JWT_ADMIN_ROLES=service_role
export GOTRUE_EXTERNAL_EMAIL_ENABLED=true GOTRUE_MAILER_AUTOCONFIRM=true GOTRUE_DISABLE_SIGNUP=false
export GOTRUE_RATE_LIMIT_EMAIL_SENT=1000 GOTRUE_LOG_LEVEL=warn
export GOTRUE_SMTP_HOST=127.0.0.1 GOTRUE_SMTP_PORT=2525 GOTRUE_SMTP_ADMIN_EMAIL=auth@petach.local GOTRUE_SMTP_SENDER_NAME=Petach
export GOTRUE_SMTP_USER=sink GOTRUE_SMTP_PASS=sink
export GOTRUE_MAILER_URLPATHS_CONFIRMATION=/auth/v1/verify GOTRUE_MAILER_URLPATHS_MAGIC_LINK=/auth/v1/verify
export GOTRUE_MAILER_TEMPLATES_MAGIC_LINK=http://127.0.0.1:2526/magic-link.html GOTRUE_MAILER_TEMPLATES_CONFIRMATION=http://127.0.0.1:2526/confirm-signup.html
export GOTRUE_MAILER_SUBJECTS_MAGIC_LINK="קוד כניסה לפתיח" GOTRUE_MAILER_SUBJECTS_CONFIRMATION="ברוכים הבאים לפתיח"
export GOTRUE_RATE_LIMIT_OTP=1000 GOTRUE_SMTP_MAX_FREQUENCY=1s
export GOTRUE_DB_MIGRATIONS_PATH="$(dirname "$(readlink -f "$BIN/auth")")/migrations"
nohup "$BIN/auth" > "$LOG/auth.log" 2>&1 &
for i in $(seq 1 60); do $PSQL/$DB -tAc "select to_regclass('auth.identities')" | grep -q identities && curl -sf http://127.0.0.1:9999/health >/dev/null && break; sleep 0.5; done

if [ "${FRESH:-0}" = "1" ]; then
  for f in supabase/migrations/*.sql; do echo "migrate $f"; $PSQL/$DB -f "$f"; done
  $PSQL/$DB -f supabase/seed.sql
  echo "seeded"
fi

cat > "$ROOT/.stack/postgrest.conf" <<CONF
db-uri = "postgres://authenticator:postgres@localhost:5432/$DB"
db-schemas = "public"
db-anon-role = "anon"
jwt-secret = "$JWT_SECRET"
server-port = 3001
server-host = "127.0.0.1"
db-extra-search-path = "public, extensions"
CONF
nohup "$BIN/postgrest" "$ROOT/.stack/postgrest.conf" > "$LOG/postgrest.log" 2>&1 &
nohup node scripts/dev-stack/proxy.mjs > "$LOG/proxy.log" 2>&1 &
sleep 1
node scripts/dev-stack/gen-keys.mjs "$JWT_SECRET" > "$ROOT/.stack/keys.env"
echo "Stack up. Gateway http://localhost:54321 ; keys in .stack/keys.env"
