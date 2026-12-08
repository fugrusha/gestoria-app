#!/usr/bin/env bash
# Manual check of GET /exchange-rates against a running API and its Postgres.
# Usage: backend/scripts/fxcheck.sh [PORT] [EMAIL] [PASSWORD] [DB]
# Defaults match the throwaway fx-check setup (API on :8001, database gestoria_fx_check).
set -euo pipefail

PORT="${1:-8001}"
EMAIL="${2:-fxcheck@example.com}"
PASSWORD="${3:-s3cret-pass}"
DB="${4:-gestoria_fx_check}"
BASE="localhost:${PORT}/api/v1"

TOKEN=$(curl -s -X POST "${BASE}/auth/login" \
  --data-urlencode "username=${EMAIL}" --data-urlencode "password=${PASSWORD}" |
  backend/.venv/bin/python -I -c 'import sys,json;print(json.load(sys.stdin)["access_token"])')

L() { curl -s -w '  [HTTP %{http_code}]\n' -H "Authorization: Bearer ${TOKEN}" "${BASE}/exchange-rates?currency=USD&date=$1"; }
P() { docker exec -i backend-db-1 psql -U gestoria -d "${DB}" -c "$1"; }

echo "Fri 2026-11-13:"; L 2026-11-13
echo "Sat 2026-11-14:"; L 2026-11-14
echo "Mon 2026-10-12:"; L 2026-10-12
echo "Sun 2026-11-15 (2nd call for the weekend):"; L 2026-11-15
P "select currency, rate_date, rate, source from exchange_rates order by rate_date desc limit 6"
P "select count(*), count(distinct (currency, rate_date)) from exchange_rates"
