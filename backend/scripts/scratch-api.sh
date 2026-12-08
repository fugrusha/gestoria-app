#!/usr/bin/env bash
# Run a scratch API against its own Postgres database, with outbound HTTPS pointed
# at a dead proxy so the ECB is unreachable (to check the exchange-rate fallback).
# Usage: backend/scripts/scratch-api.sh [PORT] [DB] [PROXY]
# Defaults: port 8001, database gestoria_fx_check, proxy http://127.0.0.1:9 (discard port).
# Pass an empty PROXY ("") to let the API reach the ECB normally.
set -euo pipefail

PORT="${1:-8001}"
DB="${2:-gestoria_fx_check}"
PROXY="${3-http://127.0.0.1:9}"

export DATABASE_URL="postgresql+psycopg://gestoria:gestoria@localhost:5432/${DB}"
if [ -n "${PROXY}" ]; then
  export HTTPS_PROXY="${PROXY}"
fi

exec backend/.venv/bin/uvicorn app.main:app --app-dir backend --port "${PORT}"
