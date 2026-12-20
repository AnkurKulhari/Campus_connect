#!/bin/sh

echo "================================================="
echo "  CampusConnect Backend Starting up on Railway   "
echo "  Port: ${PORT:-8000}                            "
echo "================================================="

set -e
alembic upgrade head

echo "==> Launching Uvicorn server on port ${PORT:-8000}..."
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --proxy-headers --forwarded-allow-ips="${FORWARDED_ALLOW_IPS:-127.0.0.1}"
