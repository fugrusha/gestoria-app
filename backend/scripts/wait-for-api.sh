#!/usr/bin/env bash
# Block until the API answers on /openapi.json, then print "ready".
# Usage: backend/scripts/wait-for-api.sh [PORT] [TIMEOUT_SECONDS]
# Exits 1 if the API is still down after the timeout.
set -uo pipefail

PORT="${1:-8001}"
TIMEOUT="${2:-120}"

for _ in $(seq 1 "${TIMEOUT}"); do
  if curl -sf -o /dev/null "http://localhost:${PORT}/openapi.json"; then
    echo ready
    exit 0
  fi
  sleep 1
done

echo "timed out after ${TIMEOUT}s waiting for localhost:${PORT}" >&2
exit 1
