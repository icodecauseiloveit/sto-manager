# ADR-003: Multi-inquilino con `organization_id` y RLS en PostgreSQL

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Varias organizaciones comparten la plataforma. Que una vea datos de otra es el peor incidente
posible del producto, y un solo `WHERE` olvidado en la API bastaría para causarlo.

## Decisión

- Toda tabla de negocio tiene `organization_id uuid NOT NULL`, RLS habilitado y forzado, y una
  política `RESTRICTIVE` que compara con `current_setting('app.org_id')`.
- La aplicación se conecta como `sto_app` (`NOBYPASSRLS`, sin DDL). Las migraciones usan
  `sto_owner`.
- Toda consulta pasa por `with_tenant(ctx)`, que fija el contexto con `set_config(..., true)`
  dentro de la transacción. Ruff impide importar `sqlalchemy` y `psycopg` fuera de `sto_api.db`
  (ajustado por la ADR-011; antes lo imponía ESLint sobre `pg`).
- La CI falla si una tabla de negocio no tiene RLS habilitado y forzado (desde F1).

## Consecuencias

- Un error en la API no expone datos de otra organización: PostgreSQL lo impide.
- Si el contexto no se fija, la conversión a `uuid` falla y la consulta no devuelve nada
  (falla cerrada).
- Cada tabla nueva exige su política y su prueba de aislamiento (definición de terminado).

## Alternativas descartadas

- Una base de datos por organización: operación y migraciones multiplicadas para una persona.
- Filtro solo en el código: depende de no olvidarlo nunca.
