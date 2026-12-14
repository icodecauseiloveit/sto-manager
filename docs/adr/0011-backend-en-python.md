# ADR-011: Backend en Python (FastAPI, SQLAlchemy 2, Alembic, psycopg 3) con uv

- Estado: Aceptada
- Fecha: 2026-12-14
- Reemplaza: ADR-004 y, para la API, la ADR-009

## Contexto

La persona que mantiene el proyecto trabaja a diario con Python (extracción de datos de Prometheus
y STO) y prefiere un backend que pueda leer, depurar y ampliar sin cambiar de lenguaje. La fase F0
ya estaba construida con Node.js y Fastify; el cambio se hace ahora, antes de que existan sesiones,
base de datos de negocio o módulos, que es cuando es más barato.

## Decisión

- **API:** FastAPI sobre uvicorn, con Pydantic 2 para validar entradas y salidas.
- **Datos:** SQLAlchemy 2 asíncrono con psycopg 3. Alembic para las migraciones (se agrega en F1,
  cuando existan las primeras tablas, para no instalar una dependencia sin uso).
- **Registro:** structlog con redacción de claves sensibles.
- **Herramientas:** uv (dependencias con `uv.lock`, `exclude-newer = "7 days"` como equivalente a
  `minimumReleaseAge`), ruff (lint, formato y reglas de seguridad `S`), mypy en modo estricto,
  pytest, pip-audit y bandit.
- **Web sin cambios:** React, Vite y TypeScript. Un `package.json` mínimo en `apps/api` traduce
  `pnpm dev`, `test`, `lint` y `typecheck` a uv para conservar una sola puerta de entrada.
- **Python 3.14**, fijado en `.python-version` y en `requires-python`.

### Cómo se conservan las garantías del plan

| Garantía | Antes (Fastify) | Ahora (FastAPI) |
|---|---|---|
| R1: negación por defecto | Hook `onRoute` | `secure_router()`: cada ruta de `/api` valida al declararse que tiene permiso del catálogo o es pública; `install_router` rechaza routers comunes y `verify_routes` revisa el resultado. No se inspeccionan estructuras internas de FastAPI. |
| Única puerta a PostgreSQL | ESLint sobre `pg` | Ruff `TID251` sobre `sqlalchemy` y `psycopg` fuera de `sto_api.db` |
| Cabeceras de seguridad | `@fastify/helmet` | Middleware ASGI propio que envuelve toda la aplicación (cubre también los errores 500) |
| Límites de tasa y de cuerpo | Complementos de Fastify | Middlewares ASGI propios, con pruebas |
| Host válido | No existía | Middleware que responde 421 si el nombre de servidor no es el esperado |
| Falla cerrado al configurar | Zod | Pydantic; los errores nombran la variable y nunca el valor |
| Recuperación si PostgreSQL se reinicia | Manejador del evento `error` del pool | `pool_pre_ping`; con prueba de integración que corta las conexiones |

## Consecuencias

- Se pierde la posibilidad de compartir código entre API y web. El catálogo de permisos vive en
  Python y la web guarda una copia; una prueba falla si dejan de coincidir. Los tipos de la web se
  generarán desde el esquema OpenAPI cuando existan endpoints de negocio (F1).
- La documentación interactiva de FastAPI (`/docs`) está desactivada: la CSP estricta la bloquearía y
  revelaría rutas. El esquema se expondrá, protegido, cuando haga falta.
- Los límites de solicitudes viven en la memoria del proceso: la API corre con un solo proceso de
  uvicorn. Con varios procesos habrá que moverlos a PostgreSQL o a Redis.
- No hay un tiempo máximo global por solicitud (existía `requestTimeout` de 30 s); la base lo
  limita con `statement_timeout` de 5 s. Se agregará con el primer módulo que haga trabajo largo.
- En Python una excepción en una solicitud no tumba el proceso (se responde 500 sin detalles);
  una configuración inválida sí lo hace salir con código 1 antes de abrir el puerto.
- La API en Windows nativo no está soportada: el controlador asíncrono de PostgreSQL requiere un
  ciclo de eventos que Windows no usa por defecto. Se desarrolla en WSL2 (ya lo exigía el plan).
- Motor de programación (CPM) y trabajos en segundo plano pasan a Python (módulo
  `sto_api.scheduling` y una cola sobre PostgreSQL por evaluar en F4).

## Alternativas descartadas

- **Django:** trae autenticación, administración y ORM, pero el aislamiento multi-inquilino con RLS
  y la negación por defecto por ruta exigen más trabajo propio y el panel de administración
  incluido no sirve para los roles del producto.
- **Seguir en Node.js:** sin costo de migración, pero alejaba el mantenimiento de la persona que
  lo sostiene.
- **SQL directo con psycopg 3, sin ORM:** más control, pero más código repetitivo y migraciones a
  mano; se puede usar `text()` de SQLAlchemy donde convenga (por ejemplo, las políticas RLS).
