# ADR-006: PostgreSQL 19 (plan B: 18.x)

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

PostgreSQL 19 salió el 19 de noviembre de 2026 con soporte hasta noviembre de 2031. La versión 1
llegará a producción en unos 7 meses.

## Decisión

Desarrollar sobre PostgreSQL 19 (`postgres:19-alpine` en local y en la CI). Antes de F7 se
verifica que pgaudit y pgBackRest soporten 19; si no, se fija la última 18.x.

## Consecuencias

- Al salir a producción, 19 tendrá varias versiones menores y se evita una migración mayor
  temprana.
- `roles.sql` y `verify-roles.sh` también se probaron sobre PostgreSQL 16, por lo que el arranque
  de roles no depende de funciones exclusivas de 19.

## Alternativas descartadas

- PostgreSQL 18: menor riesgo hoy, pero migración mayor obligatoria antes de lo necesario.
