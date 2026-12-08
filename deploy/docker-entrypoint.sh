#!/bin/sh
set -e
if [ -n "${DATABASE_URL:-}" ] || [ -n "${DATABASE_URL_HOST:-}" ]; then
  echo "[entrypoint] Applying deploy/schema.sql"
  node /app/scripts/db-migrate.mjs || exit 1
fi
exec "$@"
