#!/bin/sh
# Verifica que los roles creados por roles.sql cumplen el mínimo privilegio (docs/PLANIFICACION.md §8.1).
# Lo ejecuta la CI contra un PostgreSQL efímero; también sirve en local o en producción.
#
# Variables: PGHOST, PGPORT, DB_NAME, SUPER_PW, OWNER_PW, APP_PW
set -eu

failures=0

run() { # rol contraseña base sql
  PGPASSWORD="$2" psql -X -q -t -A -v ON_ERROR_STOP=1 -h "$PGHOST" -p "$PGPORT" -U "$1" -d "$3" -c "$4"
}

expect_ok() { # descripción rol contraseña sql [resultado esperado]
  if output=$(run "$2" "$3" "$DB_NAME" "$4" 2>&1); then
    if [ "$#" -ge 5 ] && [ "$output" != "$5" ]; then
      echo "FALLA  $1 (se obtuvo '$output', se esperaba '$5')"
      failures=$((failures + 1))
    else
      echo "ok     $1"
    fi
  else
    echo "FALLA  $1: $output"
    failures=$((failures + 1))
  fi
}

expect_denied() { # descripción rol contraseña sql
  if run "$2" "$3" "$DB_NAME" "$4" >/dev/null 2>&1; then
    echo "FALLA  $1 (se permitió)"
    failures=$((failures + 1))
  else
    echo "ok     $1"
  fi
}

expect_ok 'ningún rol sto_* es superusuario ni puede saltarse RLS o crear roles' postgres "$SUPER_PW" \
  "select count(*) from pg_roles where rolname like 'sto\_%' and (rolsuper or rolbypassrls or rolcreaterole or rolcreatedb)" 0
expect_denied 'sto_app no puede crear tablas' sto_app "$APP_PW" 'create table intruso (x int)'
expect_ok 'sto_owner crea una tabla de verificación' sto_owner "$OWNER_PW" 'create table verificacion (id int primary key)'
expect_ok 'sto_app recibe SELECT, INSERT, UPDATE y DELETE en tablas nuevas' sto_app "$APP_PW" \
  'insert into verificacion values (1); update verificacion set id = 2; delete from verificacion; select count(*) from verificacion' 0
expect_denied 'sto_app no puede vaciar tablas (TRUNCATE)' sto_app "$APP_PW" 'truncate verificacion'
expect_denied 'sto_app no puede borrar tablas' sto_app "$APP_PW" 'drop table verificacion'
expect_ok 'sto_app tiene tiempo máximo de 5 s por sentencia' sto_app "$APP_PW" 'show statement_timeout' 5s
expect_ok 'se limpia la tabla de verificación' sto_owner "$OWNER_PW" 'drop table verificacion'

PROBE_PW="probe-$(od -An -N16 -tx1 /dev/urandom | tr -d ' \n')"
run postgres "$SUPER_PW" postgres "create role sto_probe_sin_permiso login password '$PROBE_PW'" >/dev/null
expect_denied 'un rol sin permiso explícito no puede conectarse a la base' sto_probe_sin_permiso "$PROBE_PW" 'select 1'
run postgres "$SUPER_PW" postgres 'drop role sto_probe_sin_permiso' >/dev/null

if [ "$failures" -gt 0 ]; then
  echo "$failures verificaciones fallaron."
  exit 1
fi
echo 'Todas las verificaciones de privilegios pasaron.'
