# Decisiones de arquitectura (ADR)

Cada decisión relevante queda registrada con su contexto, la decisión, sus consecuencias y las
alternativas descartadas. Una ADR aceptada no se edita: si la decisión cambia, se escribe una
nueva que la reemplaza y se marca la anterior como "Reemplazada por ADR-NNN".

| ADR | Decisión | Estado |
|---|---|---|
| [001](0001-monorepo-pnpm.md) | Monorepo con pnpm workspaces y política de cadena de suministro | Aceptada |
| [002](0002-sesiones-en-servidor.md) | Sesiones en servidor con cookie `__Host-`, no JWT | Aceptada |
| [003](0003-multi-inquilino-rls.md) | Multi-inquilino con `organization_id` y RLS en PostgreSQL | Aceptada |
| [004](0004-fastify.md) | Fastify como servidor de la API | Reemplazada por la 011 |
| [005](0005-react-vite.md) | React con Vite para la web | Aceptada |
| [006](0006-postgresql-19.md) | PostgreSQL 19 (plan B: 18.x) | Aceptada |
| [007](0007-idioma-codigo-interfaz.md) | Código en inglés; interfaz y documentación en español | Aceptada |
| [008](0008-sistema-de-diseno-propio.md) | Sistema de diseño propio, sin kits de componentes | Aceptada |
| [009](0009-typescript-nativo-en-node.md) | TypeScript ejecutado directamente por Node en la API; TypeScript 6 | Solo web (API: ver 011) |
| [010](0010-herramientas-de-seguridad-en-ci.md) | Herramientas de seguridad en la CI | Aceptada |
| [011](0011-backend-en-python.md) | Backend en Python (FastAPI, SQLAlchemy 2, Alembic, psycopg 3) con uv | Aceptada |
