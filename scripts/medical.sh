#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
action="${1:-start}"
shift || true
case "$action" in
 init) node scripts/init.mjs; docker compose build ;;
 seed) docker compose exec -T backend npm run seed -w backend ;;
 *) python3 scripts/ops.py "$action" "$@" ;;
esac
