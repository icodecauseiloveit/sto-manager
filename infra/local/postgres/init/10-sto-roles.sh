#!/bin/sh
# Lo ejecuta la imagen oficial de PostgreSQL una sola vez, al crear el volumen.
# Aplica packages/db/bootstrap/roles.sql: el mismo archivo que se usará en producción.
set -eu

psql --no-psqlrc -v ON_ERROR_STOP=1 \
  --username "$POSTGRES_USER" --dbname postgres \
  -v db_name="$STO_DB_NAME" \
  -v owner_password="$STO_DB_OWNER_PASSWORD" \
  -v app_password="$STO_DB_APP_PASSWORD" \
  -f /sto/bootstrap/roles.sql
