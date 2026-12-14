# Modelo de amenazas (versión 1, fase F0)

Documento vivo (docs/PLANIFICACION.md §7.1). Se actualiza con cada funcionalidad nueva; toda
amenaza nueva entra con su mitigación y la prueba que la cubre.

## 1. Alcance de esta versión

Lo que existe en F0: API FastAPI (Python) con negación por defecto, cabeceras y errores RFC 9457; web
React servida por Vite (local) o por la API (producción); roles de PostgreSQL; repositorio,
ganchos y CI. Las sesiones, la autorización por objeto y el dominio llegan desde F1.

## 2. Activos

| Activo | Clasificación | Dónde vive |
|---|---|---|
| Datos de negocio de cada organización | Confidencial | PostgreSQL (desde F1) |
| Credenciales, secretos MFA, claves de API | Restringida | PostgreSQL con hash o cifrado (F1) |
| Secretos de configuración (`.env`, credenciales de systemd) | Restringida | Equipo local y servidor; nunca el repositorio |
| Bitácora de auditoría | Restringida | PostgreSQL, esquema `audit` (F1) |
| Código fuente y flujos de CI | Interna | GitHub |
| Respaldos | Restringida | Almacenamiento externo cifrado (F7) |

## 3. Actores

| Actor | Motivación típica |
|---|---|
| Atacante anónimo en internet | Robar credenciales o datos, abusar del servicio |
| Usuario de otra organización | Ver o alterar datos ajenos cambiando identificadores |
| Contratista con acceso legítimo | Inflar su avance o ver otros contratos |
| Administrador de organización | Elevar privilegios o borrar huellas |
| Paquete npm o PyPI comprometido | Ejecutar código en el equipo del desarrollador o en la CI |
| Bots que recorren GitHub | Encontrar secretos publicados por error |

## 4. Límites de confianza

1. Navegador ↔ proxy (HTTPS).
2. Proxy ↔ API (solo interfaz local).
3. API ↔ PostgreSQL (rol `sto_app`, bajo RLS).
4. Equipo del desarrollador ↔ GitHub (commits, ganchos).
5. GitHub ↔ registros de paquetes y acciones (CI).

## 5. Amenazas y mitigaciones

Estado: **F0** = implementado y probado en esta fase; **Fn** = planeado para la fase n.

| ID | Límite | STRIDE | Amenaza | Mitigación | Estado | Evidencia |
|---|---|---|---|---|---|---|
| T01 | 1 | Divulgación | Endpoint nuevo publicado sin control de acceso | Hook `onRoute`: la API no arranca si una ruta de `/api` no declara permiso | F0 | `authorization.test.ts` |
| T02 | 1 | Manipulación | Escritura a través de rutas de archivos estáticos | Fuera de `/api` solo se aceptan GET y HEAD | F0 | `authorization.test.ts` |
| T03 | 1 | Divulgación | Mensajes de error que revelan estructura interna | Manejador RFC 9457 sin mensajes de librerías ni trazas | F0 | `http.test.ts` |
| T04 | 1 | Manipulación | XSS o inyección de scripts de terceros | CSP sin `unsafe-inline` ni orígenes externos; sin `data:` en scripts y fuentes | F0 | `http.test.ts`; compilación sin scripts en línea |
| T05 | 1 | Suplantación | Clickjacking | `frame-ancestors 'none'` y `X-Frame-Options: DENY` | F0 | `http.test.ts` |
| T06 | 1 | Denegación | Cuerpos enormes | Límite de 1 MiB | F0 | `http.test.ts` |
| T06b | 1 | Denegación | Inundación de solicitudes | Límite global por IP (1.000 por minuto) antes de resolver la sesión; en F1, por sesión | F0 | `http.test.ts` (429 con Retry-After) |
| T07 | 2 | Suplantación | Cabeceras `X-Forwarded-*` falsificadas | `trustProxy` solo para 127.0.0.1 | F0 | Configuración en `app.ts` |
| T08 | 3 | Elevación | La aplicación crea tablas o se salta RLS | `sto_app` con `NOBYPASSRLS`, sin DDL ni `TRUNCATE` | F0 | `verify-roles.sh` en la CI |
| T09 | 3 | Denegación | Consultas que no terminan | `statement_timeout` de 5 s en el rol y en el pool | F0 | `verify-roles.sh` |
| T10 | 3 | Denegación | Reinicio de PostgreSQL tumba la API | Manejador obligatorio del evento `error` del pool | F0 | `pool.test.ts`; prueba manual de reinicio |
| T11 | 3 | Divulgación | Una organización lee datos de otra | RLS `RESTRICTIVE` por `organization_id` | F1 | Pruebas de aislamiento |
| T12 | 1 | Suplantación | Robo o adivinación de contraseñas | argon2id, MFA, límites de tasa | F1 | Matriz ASVS V6 |
| T13 | 1 | Manipulación | CSRF | Cookie `SameSite=Lax`, token en cabecera y verificación de `Origin` | F1 | Pruebas de API |
| T14 | 4 | Divulgación | Secreto subido a GitHub | `.gitignore`, gitleaks en pre-commit y CI (con canario), protección de push de GitHub | F0 | Flujo `security.yml` |
| T15 | 4 | Divulgación | Configuración con valores de ejemplo en un servidor | La API y `db:up` se niegan a arrancar con `CAMBIAR` | F0 | `tests/test_config.py`; `check-env.mjs` |
| T16 | 5 | Elevación | Paquete npm o PyPI comprometido | Edad mínima de 7 días (`minimumReleaseAge` y `exclude-newer`), `trustPolicy`, scripts bloqueados, lockfiles congelados, pip-audit | F0 | `pnpm-workspace.yaml` |
| T17 | 5 | Manipulación | Acción de GitHub alterada tras su publicación | Acciones fijadas por SHA; permisos de solo lectura por defecto | F0 | `.github/workflows/` |
| T18 | 1 | Repudio | Negar una aprobación | Bitácora encadenada por hash y reautenticación | F1 | Pruebas de bitácora |

## 6. Riesgos abiertos

- El repositorio es público: cualquier error de los controles T14 a T17 es visible al instante.
  Decisión pendiente (plan §18, punto 1).
- La compatibilidad de Dependabot con el lockfile de pnpm 12 y con `uv.lock` no está verificada; si
  falla, la cobertura de dependencias queda en `pnpm audit` y `pip-audit` semanales.
- Los límites de solicitudes están en la memoria del proceso (ADR-011): válidos solo mientras la API
  corra con un solo proceso.
- En F0 nadie tiene sesión: toda ruta protegida responde 401. El riesgo real empieza en F1.
