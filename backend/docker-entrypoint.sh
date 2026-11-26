#!/bin/sh
set -eu

# One startup path used by Render, the VPS image, and the local prod check.
# Alembic owns the schema, so changing DATABASE_URL later re-creates the same
# schema on the new database without any manual SQL.
echo "Applying database migrations..."
alembic upgrade head

# Demo/test deployments want sample data. This is idempotent and off by default
# anywhere real patient data could ever be present.
if [ "${SEED_ON_START:-false}" = "true" ]; then
    echo "Seeding demo data (idempotent)..."
    python -m app.seed
fi

echo "Starting API on port ${PORT:-8000}..."
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}"
