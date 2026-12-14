# STO Manager: plan maestro de ingeniería, seguridad y diseño

| Campo | Valor |
|---|---|
| Documento | `docs/PLANIFICACION.md` |
| Versión | 0.2: F0 construida y backend cambiado a Python (ADR-011) |
| Fecha | 14 de diciembre de 2026 |
| Propietario del producto | Gary |
| Estado | Aprobado el 14 de diciembre de 2026. En ejecución: F0 completa; el siguiente paso es F1. |
| Repositorio | `github.com/icodecauseiloveit/sto-manager` (hoy **público**, ver §11.1) |
| Cambios de la versión 0.2 | El backend pasa de Node.js (Fastify) a Python (FastAPI, SQLAlchemy 2, Alembic, psycopg 3) con uv: §4.1 a §4.4, §6.8, §7.2, §7.3, §7.9, §8.2, §10.5, §11.3 a §11.4, §12.1, §13.2 y §18. La web, la seguridad, el modelo de datos y la hoja de ruta no cambian. |

## Cómo leer este documento

- Se usan palabras normativas con el sentido de la RFC 2119: **DEBE** y **NO DEBE** son obligatorias; **DEBERÍA** admite excepción justificada por escrito; **PUEDE** es opcional.
- Toda desviación de una regla **DEBE** quedar registrada como una decisión de arquitectura (ADR) en `docs/adr/`, con fecha, motivo y alternativa descartada.
- El documento se revisa al cerrar cada fase de la hoja de ruta (§16).
- En la solicitud original aparece "seguridad de bases de datos rtl". Se interpreta como **RLS** (*Row-Level Security*, seguridad a nivel de fila de PostgreSQL), que es el mecanismo central de aislamiento de datos de este plan (§8).

## Índice

1. Visión, alcance y premisas
2. Principios no negociables
3. Marco normativo y de referencia
4. Arquitectura y stack
5. Modelo de dominio y datos
6. Identidad, sesiones y control de acceso
7. Seguridad de la aplicación
8. Seguridad de la base de datos (RLS)
9. Protección de datos personales
10. Gestión de secretos: regla cero
11. Repositorio GitHub y cadena de suministro
12. Entornos: local y servidor Linux
13. Calidad, pruebas y definición de terminado
14. Premisas de diseño de interfaz
15. Vista de administración
16. Hoja de ruta por fases
17. Riesgos del proyecto
18. Decisiones pendientes
19. Glosario
20. Referencias

---

## 1. Visión, alcance y premisas

### 1.1 Qué es

STO Manager es una plataforma SaaS para planear, ejecutar y cerrar proyectos de mantenimiento mayor, en especial paradas de planta (STO: *shutdown, turnaround, outage*), y proyectos de mantenimiento en general. Reúne en un solo lugar el alcance, las fases, los hitos, la programación, el avance, los riesgos, los compromisos y las evidencias, con trazabilidad completa de quién cambió qué y cuándo.

### 1.2 Para quién

Gerentes de parada, planeadores y programadores, supervisores de frente, contratistas, auditores y administradores de cada organización cliente.

### 1.3 La pregunta que la interfaz debe responder en segundos

> ¿Qué se está desviando ahora, cuánto afecta la ruta crítica y quién lo está atendiendo?

Todas las decisiones de diseño y de producto se evalúan contra esta pregunta.

### 1.4 Alcance de la versión 1 (MVP)

- Portafolio de paradas y proyectos por organización, planta y unidad.
- Fases e hitos con plantilla configurable (hitos relativos en semanas antes del inicio, "T-semanas").
- Alcance: paquetes de trabajo y órdenes, con importación validada desde Excel o CSV.
- Programa: EDT/WBS, actividades, dependencias, ruta crítica (CPM), calendarios, línea base y control de cambios.
- Avance: reporte por turno, curva S planeada frente a real.
- Riesgos, lecciones aprendidas y compromisos (versión básica).
- Documentos y evidencias con control de acceso.
- Exportación a Excel y CSV, y un punto de lectura para Power BI con clave de API de solo lectura.
- Vista de administración completa (§15).

### 1.5 Fuera de alcance de la versión 1

Compras y ERP, nómina, mantenimiento rutinario (CMMS completo), aplicación móvil nativa, trabajo sin conexión, inicio de sesión único (SSO) y la integración con Prometheus (API STO). Todo esto queda en la fase F8 (§16).

### 1.6 Premisas

| ID | Premisa | Consecuencia |
|---|---|---|
| P1 | Funciona primero en local y luego se despliega en un servidor Linux sin cambiar el código. | Toda diferencia entre entornos se expresa como configuración (§12). |
| P2 | Lo construye una sola persona al inicio. | Monolito modular, una base de datos, sin microservicios ni infraestructura que no se pueda operar solo. |
| P3 | Varias organizaciones desde el primer día (multi-inquilino). | Aislamiento por organización en la base de datos con RLS (§8). Convertir después un sistema de una sola organización es caro y riesgoso. |
| P4 | Interfaz en español de Colombia. | Textos externalizados desde el inicio para poder añadir idiomas sin reescribir pantallas. |
| P5 | Los datos de desarrollo y pruebas son siempre sintéticos. | Nunca se cargan datos reales de clientes ni del empleador en local, en pruebas ni en el repositorio. |

---

## 2. Principios no negociables

| ID | Principio | En la práctica |
|---|---|---|
| R1 | Seguridad por diseño y por defecto | Todo está negado hasta que un permiso lo habilita. Una ruta sin permiso declarado impide que la aplicación arranque (§6.8). |
| R2 | El servidor es la única autoridad | El navegador nunca decide qué puede ver o editar un usuario; solo refleja lo que el servidor permitió. |
| R3 | Ningún secreto en el repositorio, nunca | Claves de API, contraseñas, certificados, cadenas de conexión y respaldos jamás llegan a GitHub, ni siquiera en un commit que luego se borre (§10). |
| R4 | Privacidad desde el diseño | Se recolecta el mínimo dato personal necesario, con finalidad declarada y plazo de retención (§9). |
| R5 | Aislamiento en la base de datos, no solo en el código | Un error en el código de la API no puede exponer datos de otra organización porque PostgreSQL lo impide (§8). |
| R6 | Trazabilidad inalterable | Todo cambio relevante deja un registro de auditoría encadenado por hash que no se puede editar ni borrar (§8.5). |
| R7 | Fallar cerrado | Ante un error, una configuración faltante o un estado inesperado, el sistema niega el acceso; nunca lo concede por omisión. |
| R8 | Paridad entre local y producción | HTTPS, cookies seguras, RLS y roles de base de datos funcionan igual en local que en el servidor. |
| R9 | Dependencias mínimas y verificadas | Cada paquete nuevo se justifica y se revisa; los scripts de instalación están bloqueados por defecto (§11.4). |
| R10 | Usable en campo | Responsive desde 360 px, táctil, legible bajo el sol en una tableta y accesible según WCAG 2.2 AA (§14). |

---

## 3. Marco normativo y de referencia

### 3.1 Nota sobre "cumplir ISO"

Las normas ISO/IEC 27001 y 27701 certifican el **sistema de gestión de una organización**, no un software. Este proyecto se diseña para que el producto **soporte y facilite** esos controles y para que una organización que lo use (o la empresa que lo opere como SaaS) pueda certificarse sin rehacer el sistema. En documentos comerciales se dirá "diseñado conforme a los controles de ISO/IEC 27001:2022", nunca "certificado ISO".

### 3.2 Normas y estándares

| Referencia | Uso en el proyecto |
|---|---|
| ISO/IEC 27001:2022 | Estructura de seguridad y controles del Anexo A como lista de verificación de diseño: control de acceso, criptografía, registro, desarrollo seguro, proveedores, continuidad. |
| ISO/IEC 27002:2022 | Guía de implementación de esos controles. |
| ISO/IEC 27701:2025 | Gestión de privacidad. Desde la edición de octubre de 2025 es una norma independiente que ya no exige implementar primero 27001. |
| ISO/IEC 27017 y 27018 | Controles para servicios en la nube y para datos personales en nube pública. Aplican al operar como SaaS. |
| ISO/IEC 27034 | Seguridad de aplicaciones a lo largo del ciclo de vida. |
| ISO/IEC 27035 | Gestión de incidentes de seguridad (§9.6). |
| ISO/IEC 25010:2023 | Modelo de calidad del producto para los requisitos no funcionales (§13.1). |
| ISO 31000 | Gestión de riesgos del proyecto y del producto (§17). |
| ISO 22301 | Continuidad: objetivos de recuperación y pruebas de restauración (§8.6). |
| ISO 55001:2024 e ISO 14224 | Gestión de activos y taxonomía de equipos y datos de mantenimiento, base del modelo de equipos (§5). |
| ISO 21502 | Gestión de proyectos: fases, línea base, control de cambios. |
| ISO 8601 | Formato de fechas y horas en datos e intercambio. |
| OWASP Top 10:2025 | Mapa de riesgos web (§7.10). |
| OWASP ASVS 5.0.0 | Verificación técnica. Objetivo: nivel 2 completo; nivel 3 en autenticación, sesiones y autorización (§7.11). |
| NIST SP 800-63B-4 | Reglas de contraseñas, MFA y sesiones (§6.1). |
| NIST SP 800-218 (SSDF) | Prácticas de desarrollo seguro en el flujo de trabajo. |
| OpenSSF Scorecard y SLSA | Seguridad del repositorio y de la cadena de suministro (§11). |
| CIS Benchmarks | Endurecimiento del servidor Linux y de PostgreSQL (§12.2). |
| WCAG 2.2 nivel AA | Accesibilidad (§14.10). |
| ANSI/ISA-101 (HMI) e ISA-5.1 | Inspiración de diseño: interfaces de sala de control y simbología de instrumentación (§14). |

### 3.3 Marco legal colombiano

| Norma | Qué exige al producto |
|---|---|
| Ley Estatutaria 1581 de 2012 | Principios del tratamiento de datos personales, autorización del titular, derechos de consulta y reclamo, deberes del responsable y del encargado. |
| Decreto 1377 de 2013 (compilado en el Decreto 1074 de 2015) | Autorización, aviso de privacidad, política de tratamiento, transferencias y transmisiones. |
| Decreto 090 de 2018 | Obligación de inscribir bases de datos en el Registro Nacional de Bases de Datos (RNBD) para sociedades por encima del umbral de activos que fija la norma. |
| Circular Única de la SIC | Reporte de incidentes de seguridad y de reclamos en el RNBD (§9.6). |
| Ley 1273 de 2009 | Delitos informáticos; relevante para la respuesta a incidentes y la conservación de evidencia. |
| Proyecto de Ley Estatutaria 282 de 2026 Cámara | Reforma parcial de la Ley 1581, radicada en agosto de 2026. **No está vigente.** El diseño se prepara para ella (§9.7). |

---

## 4. Arquitectura y stack

### 4.1 Vista general y límites de confianza

```
 Navegador (escritorio, tableta, móvil)
        │  HTTPS, TLS 1.3                         ◀── límite de confianza 1
        ▼
 ┌────────────────────────────────┐
 │ Proxy inverso (Caddy)          │  TLS, HSTS, límites de tamaño, registro de acceso
 └───────────────┬────────────────┘
                 │ HTTP solo en 127.0.0.1 o socket Unix
                 ▼
 ┌────────────────────────────────┐      ┌───────────────────────────┐
 │ API Python 3.14 (FastAPI)      │─────▶│ Trabajos en segundo plano │
 │ sesión, autorización,          │      │ (cola sobre PostgreSQL:   │
 │ validación, auditoría,         │      │ importaciones, correos)   │
 │ sirve la aplicación web        │      └─────────────┬─────────────┘
 └───────────────┬────────────────┘                    │
                 │ rol sto_app, sin privilegios de dueño ◀── límite 2
                 ▼                                      ▼
 ┌──────────────────────────────────────────────────────────────────┐
 │ PostgreSQL 19 con RLS, pgaudit, respaldos cifrados                │
 └──────────────────────────────────────────────────────────────────┘
                 │
 Evidencias: disco cifrado fuera de la raíz web (luego, almacenamiento S3 compatible)
 Servicios externos: correo transaccional; en F8, Prometheus (API STO) y SSO  ◀── límite 3
```

Es un **monolito modular**: un solo proceso de API con módulos internos bien separados (identidad, administración, paradas, programa, avance, documentos). Se puede partir más adelante si la carga lo justifica; hoy no lo justifica.

### 4.2 Stack elegido

| Capa | Elección | Motivo |
|---|---|---|
| Entorno de ejecución (API) | Python 3.14 | Versión estable más reciente con soporte de seguridad hasta octubre de 2030. Versión fijada en `.python-version` y en `requires-python` de `apps/api/pyproject.toml`. Se aplican las versiones de seguridad el mismo mes en que salen (ADR-011). |
| Lenguaje | Python con `mypy --strict` en la API; TypeScript 6 estricto en la web | Los tipos de Python se verifican en la CI igual que los de TypeScript. La web conserva TypeScript porque corre en el navegador. |
| Monorepo | pnpm 12 (web y herramientas) y uv (API) | pnpm instala y verifica la web; uv instala la API con `uv.lock` y `exclude-newer = "7 days"`. Un `package.json` mínimo en `apps/api` traduce `pnpm dev`, `test`, `lint` y `typecheck` a uv (§11.4). |
| API | FastAPI sobre uvicorn | Esquemas Pydantic para toda entrada y salida. La negación por defecto se impone con `secure_router()`: una ruta de `/api` sin permiso declarado impide arrancar. Cabeceras, límite de solicitudes y de cuerpo son middlewares ASGI propios, sin dependencias adicionales. |
| Validación | Pydantic 2 | Rechaza propiedades desconocidas y no repite la entrada en los errores. La web validará los formularios con su propio esquema, generado a partir del esquema OpenAPI de la API. |
| Base de datos | PostgreSQL 19 | Versión mayor más reciente (19 de noviembre de 2026), con soporte hasta noviembre de 2031. Producción llegará en unos 7 meses, cuando 19 ya tenga varias versiones menores; así se evita una migración mayor poco después de salir. Plan B: 18.x si pgaudit o pgBackRest no soportan 19 al llegar a F7. |
| Acceso a datos | SQLAlchemy 2 asíncrono, psycopg 3 y Alembic | Consultas siempre parametrizadas; migraciones versionadas. Las políticas RLS se escriben en SQL explícito dentro de las migraciones, revisable línea por línea. El módulo `sto_api.db` es la única puerta a PostgreSQL (regla de ruff `TID251`). |
| Trabajos | Cola sobre PostgreSQL (a evaluar en F4: procrastinate) | Evita operar Redis en la versión 1. La decisión se toma cuando se necesiten exportaciones e importaciones. |
| Web | React, Vite, TanStack Router, TanStack Query, TanStack Table y Virtual | Guardas por ruta, carga diferida de código por rol, tablas de miles de filas con virtualización. |
| Estilos | CSS nativo con variables (tokens) y CSS Modules | Sin kits de componentes prediseñados, para no heredar una apariencia genérica (§14.2). |
| Visualización | SVG propio con escalas de D3 | Riel H, Gantt y curva S a la medida (§14.7). |
| Motor de programación | Módulo puro `sto_api.scheduling` | CPM, holguras, calendarios y nivelación como funciones puras con pruebas. Se migra y endurece la lógica ya explorada en el Project Planner. Si la web necesita simular "qué pasaría si" sin viajar al servidor, se evaluará un puerto a TypeScript con pruebas compartidas. |
| Registro | structlog | JSON estructurado con redacción automática de secretos. |
| Pruebas | pytest, Vitest, Playwright, axe-core, OWASP ZAP, k6 | Ver §13.2. |
| Local | Docker Compose (PostgreSQL, Mailpit, ClamAV) y mkcert | HTTPS real en local para que las cookies seguras funcionen igual que en producción. |
| Producción | Ubuntu Server LTS, Caddy, systemd, pgBackRest | Ver §12.2. |

**Por qué sesiones en servidor y no JWT.** Una sesión guardada en el servidor y referenciada por una cookie `HttpOnly` se puede revocar al instante (retiro de un empleado, robo de dispositivo), ningún token queda al alcance de JavaScript y hay menos piezas criptográficas que mantener. Los JWT solo se considerarán para integraciones entre máquinas en F8.

### 4.3 Estructura del repositorio

```
sto-manager/
├── apps/
│   ├── api/                 API FastAPI (Python); migraciones y políticas RLS
│   └── web/                 Aplicación web React + Vite
├── packages/
│   ├── shared/              Tipos para la web y copia del catálogo de permisos
│   └── ui/                  Sistema de diseño: tokens y componentes
├── infra/
│   ├── db/bootstrap/        Roles de PostgreSQL con mínimo privilegio y su verificación
│   ├── local/               docker-compose.yml (servicios solo en 127.0.0.1)
│   └── deploy/              Unidades systemd, Caddyfile, scripts (sin secretos)
├── docs/
│   ├── PLANIFICACION.md     Este documento
│   ├── adr/                 Decisiones de arquitectura
│   ├── seguridad/           Modelo de amenazas, matriz ASVS, runbooks de incidentes
│   ├── privacidad/          Inventario de datos, política de tratamiento, avisos
│   └── glosario.md          Términos de dominio en español ↔ nombres en código
├── .github/                 Flujos de CI, Dependabot, CODEOWNERS
├── .gitignore               Bloquea .env, llaves, respaldos y volcados (§10.4)
├── .gitleaks.toml           Reglas de detección de secretos
├── .env.example             Solo marcadores de posición, nunca valores reales
├── .node-version            Node.js para la web y las herramientas
├── .python-version          Python para la API
├── SECURITY.md              Cómo reportar vulnerabilidades
└── README.md
```

### 4.4 Decisiones de arquitectura iniciales

| ADR | Decisión |
|---|---|
| 001 | Monorepo con pnpm workspaces. |
| 002 | Sesiones en servidor con cookie `__Host-`, no JWT. |
| 003 | Multi-inquilino con columna `organization_id` y RLS en PostgreSQL. |
| 004 | Fastify como servidor de la API. **Reemplazada por la 011.** |
| 005 | React con Vite para la web. |
| 006 | PostgreSQL 19 como base de datos (plan B: 18.x). |
| 007 | Código y base de datos en inglés; interfaz y documentación en español, con glosario. |
| 008 | Sin kits de componentes de terceros; sistema de diseño propio. |
| 009 | TypeScript ejecutado directamente por Node en la API; TypeScript 6 mientras typescript-eslint no soporte la 7. **En la API, reemplazada por la 011; sigue vigente para la web.** |
| 010 | Herramientas de seguridad en la CI: gitleaks con canario, pnpm audit, y CodeQL y revisión de dependencias cuando el repositorio sea público. |
| 011 | Backend en Python (FastAPI, SQLAlchemy 2, Alembic, psycopg 3), gestionado con uv. La web sigue en React y TypeScript. |

---

## 5. Modelo de dominio y datos

### 5.1 Entidades principales

| Grupo | Entidades |
|---|---|
| Plataforma | Organization, User, Membership, Role, Permission, Session, ApiKey, AuditEvent, PrivacyRequest |
| Activos | Site (planta), Unit (unidad de proceso), Equipment (TAG y clase según ISO 14224) |
| Evento | Turnaround (parada o proyecto), Phase, Milestone, Baseline, ChangeRequest |
| Alcance | WorkPackage, WorkOrder, Discipline, Contractor, WorkFront |
| Programa | WbsNode, Activity, Dependency, Calendar |
| Control | ProgressReport, Risk, LessonLearned, Commitment, Document |

Las fases de una parada y las plantillas de hitos **no se fijan en el código**: cada organización las configura desde la administración (§15), partiendo de una plantilla por defecto.

### 5.2 Convenciones obligatorias de datos

| Regla | Detalle |
|---|---|
| Identificadores | UUIDv7 generado por PostgreSQL (`uuidv7()`). No son secuenciales ni adivinables, aunque la protección real es la autorización, no el identificador. |
| Organización | Toda tabla de negocio **DEBE** tener `organization_id uuid NOT NULL` y política RLS. |
| Tiempo | `timestamptz` en UTC. La conversión a America/Bogota ocurre solo en la presentación. |
| Tiempos relativos | Se guardan fechas absolutas; "T-12 semanas" o "H+38" se calculan al mostrar, nunca se almacenan. |
| Auditoría de fila | `created_at`, `created_by`, `updated_at`, `updated_by`. |
| Concurrencia | Columna `version integer`. Una edición con versión vieja se rechaza (dos planeadores editando la misma actividad no se pisan). |
| Borrado | Borrado lógico con `deleted_at` y purga definitiva programada según la política de retención. |
| Dinero | `numeric(18,2)` más moneda; nunca `float`. |
| Catálogos | Disciplinas, estados, tipos de hito y similares son tablas configurables por organización, no enumeraciones fijas. |

### 5.3 Clasificación de la información (ISO/IEC 27001, control 5.12)

| Nivel | Ejemplos | Controles mínimos |
|---|---|---|
| Pública | Página de inicio de sesión, política de privacidad | Integridad |
| Interna | Catálogos, plantillas de fases | Autenticación |
| Confidencial | Alcance, programa, avance, costos, datos personales de usuarios | Autenticación, autorización por objeto, RLS, TLS, cifrado en reposo |
| Restringida | Credenciales, secretos MFA, claves de API, bitácora de auditoría, respaldos | Lo anterior más cifrado de campo o hash, acceso por rol específico y registro de cada acceso |

---

## 6. Identidad, sesiones y control de acceso

### 6.1 Autenticación (NIST SP 800-63B-4 y ASVS 5.0 capítulo V6)

- Registro solo por **invitación** del administrador de la organización. Enlace de un solo uso, válido 72 horas.
- Contraseña de **mínimo 15 caracteres**, máximo de al menos 64, cualquier carácter Unicode permitido, se puede pegar (gestores de contraseñas).
- **Sin** reglas de composición (mayúsculas, símbolos) y **sin** cambio periódico forzado. El cambio se exige solo ante evidencia de compromiso.
- Lista de bloqueo: contraseñas comunes, el nombre del producto, el correo del usuario y, cuando haya conexión, contraseñas filtradas mediante consulta de anonimato k (solo se envía un prefijo del hash).
- Almacenamiento con **argon2id**, mínimo `m=19 MiB, t=2, p=1` (recomendación de OWASP), calibrado en el servidor real para unos 300 ms.
- **MFA** con TOTP (RFC 6238) y llaves de acceso (passkeys/WebAuthn con verificación de usuario). Sin SMS. Obligatoria para administradores y gerentes; la política por rol se configura en la administración. Diez códigos de recuperación de un solo uso, guardados con hash.
- Mensaje de error único: "Correo o contraseña incorrectos." La recuperación de contraseña responde igual exista o no la cuenta.
- Limitación progresiva por cuenta y por IP (§7.7). Se evita el bloqueo duro de cuentas para que un atacante no pueda dejar a nadie por fuera.
- **Reautenticación** (contraseña y MFA en los últimos 5 minutos) para aprobar líneas base, cambiar roles, crear claves de API, exportar la bitácora o cambiar políticas de seguridad.
- Token de restablecimiento de un solo uso, válido 20 minutos; al usarlo se cierran todas las sesiones del usuario.

### 6.2 Sesiones (ASVS 5.0 capítulo V7)

- Identificador de 256 bits de un generador criptográfico. En la base de datos solo se guarda su hash SHA-256: una copia de la base no permite secuestrar sesiones.
- Cookie `__Host-sto_sid` con `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` y sin `Domain`.
- Se usa `Lax` y no `Strict` para que un enlace recibido por correo ("revise este hito") abra la aplicación con la sesión activa. Las peticiones que cambian datos se protegen además con token anti-CSRF y verificación de la cabecera `Origin` (§7.3).
- Inactividad: 30 minutos. Duración absoluta: 12 horas, el largo de un turno. Ambos configurables por la organización dentro de esos topes.
- Se rota el identificador al iniciar sesión, al completar MFA y al cambiar privilegios.
- Un cambio de rol o de permisos invalida las sesiones activas del usuario afectado.
- El usuario ve sus sesiones activas (dispositivo, ubicación aproximada, último uso) y puede cerrarlas. El administrador puede cerrar las de cualquier usuario de su organización.

### 6.3 Roles predefinidos

| Rol | Propósito | Alcance de los datos |
|---|---|---|
| Operador de plataforma | Opera el SaaS: organizaciones, planes, salud del sistema. | **Ninguno** sobre datos de negocio de clientes. Solo con "acceso de soporte" temporal (máximo 24 horas), concedido por el administrador del cliente, de solo lectura por defecto, auditado y visible para el cliente. |
| Administrador de organización | Usuarios, roles, políticas, personalización. | Toda su organización. |
| Gerente de parada | Dirige el evento; aprueba línea base, cambios y cierre. | Las paradas asignadas. |
| Planeador o programador | Construye alcance, programa e hitos; consolida avance. | Las paradas asignadas. |
| Supervisor de frente | Reporta y gestiona el avance de su frente. | Sus frentes. |
| Contratista | Reporta avance y evidencias de su contrato. | Solo sus paquetes y órdenes. |
| Auditor | Control interno: lee todo y revisa la bitácora. | Toda la organización, sin editar. |
| Lector | Consulta. | Paradas asignadas, sin editar ni exportar. |

El administrador **PUEDE** crear roles personalizados a partir del catálogo, con una restricción: **nadie puede otorgar un permiso que no tiene**.

### 6.4 Catálogo de permisos

Formato `recurso.acción`. La fuente de verdad es `apps/api/src/sto_api/security/permissions.py`; la web guarda una copia en `packages/shared` y una prueba falla si dejan de coincidir.

```text
turnaround.view        turnaround.create      turnaround.edit
turnaround.approve_baseline                   turnaround.close
milestone.view         milestone.edit         milestone.approve
scope.view             scope.edit             scope.import
activity.view          activity.edit          activity.report_progress
risk.view              risk.edit              commitment.view   commitment.edit
document.view          document.upload        document.delete
report.view            report.export
admin.users.manage     admin.roles.manage     admin.policies.manage
admin.branding.manage  admin.catalogs.manage  admin.apikeys.manage
admin.audit.view       admin.audit.export     admin.privacy.manage
platform.orgs.manage   platform.support_access
```

### 6.5 Matriz de vistas por rol (valores por defecto)

| Vista | Plataforma | Admin org. | Gerente | Planeador | Supervisor | Contratista | Auditor | Lector |
|---|---|---|---|---|---|---|---|---|
| Centro de mando | — | L | L | L | L* | L* | L | L |
| Portafolio de paradas | — | L | A | E | L* | — | L | L |
| Fases e hitos | — | L | A | E | L | L* | L | L |
| Alcance (paquetes y órdenes) | — | L | A | E | E* | L* | L | L |
| Programa (Gantt y CPM) | — | L | A | E | L* | L* | L | L |
| Avance y curva S | — | L | A | E | E* | E* | L | L |
| Riesgos y lecciones | — | L | A | E | E* | E* | L | L |
| Compromisos | — | L | A | E | E* | E* | L | L |
| Documentos y evidencias | — | L | A | E | E* | E* | L | L |
| Reportes y exportaciones | — | L | E | E | L* | L* | E | L |
| Administración de la organización | — | C | — | — | — | — | L† | — |
| Consola de plataforma | C | — | — | — | — | — | — | — |

Leyenda: **L** ver. **E** crear, editar o exportar. **A** todo lo de E más aprobar y cerrar. **C** configurar. **\*** solo dentro de su alcance (frente asignado o contrato). **†** solo bitácora y políticas, sin cambios. **—** sin acceso: el menú no muestra la opción y la API responde 403 o 404.

### 6.6 Por qué conocer la URL no da acceso

La protección tiene cuatro capas. Solo las dos primeras son controles de seguridad; las otras dos son defensa en profundidad y experiencia de uso.

1. **API:** cada petición pasa por sesión válida, permiso de la ruta y autorización sobre el objeto concreto (¿pertenece a su organización? ¿a su frente? ¿su estado permite editarlo?).
2. **Base de datos:** RLS filtra por organización y alcance aunque la API tuviera un error (§8.2).
3. **Entrega de código:** el código de la administración se compila en un paquete separado que el servidor solo entrega a sesiones con permisos `admin.*`. El código del navegador nunca se considera secreto; esto solo reduce superficie.
4. **Enrutador web:** las guardas de TanStack Router redirigen al inicio de sesión o a "sin acceso". Es comodidad, no seguridad.

Códigos de respuesta: **403** cuando el usuario no tiene el permiso de la función (que la función existe no es secreto); **404** cuando el objeto no existe **o** pertenece a otra organización o fuera de su alcance, para no revelar su existencia. Tras iniciar sesión, la redirección de regreso solo acepta rutas relativas del mismo origen (evita redirecciones abiertas).

### 6.7 Control de edición

- **Por estado:** una actividad incluida en una línea base aprobada solo cambia mediante una solicitud de cambio aprobada por el gerente.
- **Por campo:** un contratista puede reportar porcentaje de avance y adjuntar evidencias, pero no cambiar fechas planeadas ni duraciones. La API rechaza campos no permitidos en lugar de ignorarlos en silencio.
- **Por rango:** el avance no puede bajar sin justificación ni superar 100 %; una fecha real no puede estar en el futuro.
- **Concurrencia:** edición con versión obsoleta devuelve 409 con el cambio del otro usuario.
- **Segregación de funciones (ISO/IEC 27001, control 5.3):** quien propone un cambio de línea base no puede aprobarlo. Un administrador no puede quitarse a sí mismo la MFA obligatoria ni dejar la organización sin otro administrador con MFA.

### 6.8 Código de referencia

```python
# apps/api/src/sto_api/http/authorization.py
# Negación por defecto: si una ruta de /api no declara permiso ni se marca pública,
# la aplicación no arranca. Imposible olvidar proteger un endpoint.
class SecureAPIRoute(APIRoute):
    def __init__(self, path, endpoint, **kwargs):
        if is_api_path(path) and not access_declared(kwargs.get("dependencies")):
            raise RouteSecurityError(f"Ruta sin permiso declarado: {path}")
        super().__init__(path, endpoint, **kwargs)

def require(permission: Permission):
    async def check(request: Request) -> AuthContext:
        auth = await request.app.state.resolve_auth(request)
        if auth is None:
            raise unauthorized()                    # 401: sin sesión
        if permission not in auth.permissions:
            raise forbidden()                       # 403: sin permiso de la función
        return auth
    ...

# apps/api/src/sto_api/modules/activities/routes.py
router = secure_router()

@router.patch("/api/activities/{activity_id}", dependencies=[require(Permission.ACTIVITY_EDIT)])
async def edit_activity(activity_id: UUID, body: ActivityPatch, auth: AuthDep):
    async with with_tenant(auth) as session:
        activity = await activities.find_for_update(session, activity_id)  # RLS filtra
        if activity is None:
            raise not_found()                       # 404 aunque exista en otra organización
        assert_editable(auth, activity, body)       # estado, campos, rangos, versión
        return await activities.update(session, activity, body)  # auditoría en la misma transacción
```

---

## 7. Seguridad de la aplicación

### 7.1 Modelo de amenazas (STRIDE)

El modelo completo vive en `docs/seguridad/modelo-amenazas.md` y se actualiza con cada funcionalidad nueva. Resumen:

| Amenaza | Ejemplo en STO Manager | Mitigación |
|---|---|---|
| Suplantación | Roban la contraseña de un planeador. | MFA, llaves de acceso, aviso de inicio de sesión desde dispositivo nuevo, sesiones revocables. |
| Manipulación | Un contratista sube su avance llamando la API directamente. | Autorización por objeto y por campo, validación de rangos, aprobación del supervisor, bitácora encadenada. |
| Repudio | "Yo no aprobé esa línea base." | Bitácora inalterable con actor, hora, IP, valores antes y después; reautenticación para aprobar. |
| Divulgación | Cambiar el identificador en la URL para ver otra organización. | RLS, respuesta 404 entre organizaciones, identificadores no secuenciales. |
| Denegación de servicio | Exportaciones masivas o fuerza bruta contra el inicio de sesión. | Límites de tasa, trabajos pesados en cola, tiempos máximos. |
| Elevación de privilegios | Un administrador de organización intenta darse permisos de plataforma. | Catálogos separados, nadie otorga lo que no tiene, cambios sobre administradores con reautenticación y auditoría. |

### 7.2 Entradas y salidas

- Toda entrada (cuerpo, parámetros, consulta, cabeceras usadas, archivos) se valida con un modelo Pydantic que **rechaza** propiedades desconocidas.
- Consultas a la base de datos siempre parametrizadas mediante SQLAlchemy. Concatenar SQL con datos del usuario está prohibido y lo detecta el análisis estático.
- React codifica la salida por defecto. `dangerouslySetInnerHTML` está prohibido salvo en un componente único de texto enriquecido que pasa por DOMPurify con lista de etiquetas permitidas.
- Filtros y ordenamientos dinámicos solo aceptan nombres de columna de una lista permitida.

### 7.3 Protección en el navegador

Cabeceras emitidas por la API (middleware ASGI propio que envuelve toda la aplicación, así que también cubre las respuestas de error 500) y verificadas en pruebas:

```text
Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self';
  img-src 'self' data: blob:; font-src 'self'; connect-src 'self';
  frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none';
  upgrade-insecure-requests
Strict-Transport-Security: max-age=63072000; includeSubDomains
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=()
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Resource-Policy: same-origin
```

- Sin scripts ni estilos en línea; sin CDN de terceros. Las fuentes tipográficas se alojan en el propio servidor (también evita enviar la IP del usuario a terceros).
- Se evaluará `require-trusted-types-for 'script'` en F6 según compatibilidad.
- CORS: solo el mismo origen. No se habilita `Access-Control-Allow-Origin: *` en ningún caso.
- CSRF: token sincronizador enviado en la cabecera `X-STO-CSRF` en toda petición que cambie datos, más verificación de `Origin` y la cookie `SameSite=Lax`.

### 7.4 Archivos y evidencias

- Lista permitida: PDF, PNG, JPG, XLSX, DOCX. El tipo se verifica por sus bytes iniciales, no por la extensión.
- Tamaño máximo 25 MB por archivo (configurable hacia abajo por la organización).
- Se guardan fuera de la raíz web con nombre UUID; el nombre original se guarda como dato.
- Análisis antivirus con ClamAV antes de quedar disponibles.
- Las imágenes se recodifican para eliminar metadatos EXIF, incluida la ubicación GPS de la foto.
- Se descargan solo a través de un endpoint autorizado con `Content-Disposition: attachment` y `nosniff`.

### 7.5 Importación y exportación

- Importaciones de Excel o CSV en cola, con límite de filas, validación fila por fila y vista previa de errores antes de aplicar.
- **Inyección de fórmulas:** al exportar, toda celda que empiece por `=`, `+`, `-`, `@`, tabulación o retorno de carro se antepone con un apóstrofo. Al importar, las fórmulas se tratan como texto.
- Toda exportación queda en la bitácora: quién, qué filtros, cuántas filas.

### 7.6 Claves de API para integraciones (Power BI y otras)

- Formato `stok_<id>_<secreto>`. El prefijo propio permite que gitleaks y el escaneo de GitHub las detecten si alguien las pega en un commit.
- Se muestran **una sola vez** al crearlas. En la base de datos solo se guarda el `id` y el SHA-256 del secreto.
- Cada clave tiene alcance (por ejemplo, solo lectura de avance de una parada), vencimiento máximo de un año, lista opcional de IP permitidas y registro de último uso.
- Revocación inmediata desde la administración.

### 7.7 Límites contra abuso

| Recurso | Límite inicial |
|---|---|
| Inicio de sesión | 5 intentos por minuto por cuenta y 20 por IP, con espera progresiva |
| API general | 300 peticiones por minuto por sesión (en F0, sin sesiones todavía: 1.000 por minuto por IP, para no bloquear a usuarios detrás de una misma IP corporativa) |
| Exportaciones | 10 por hora por usuario |
| Cuerpo JSON | 1 MB |
| Paginación | máximo 500 filas por página |
| Tiempo de petición | 30 s en la API; 5 s por consulta SQL en la API y 60 s en trabajos |

### 7.8 Errores y condiciones excepcionales (OWASP A10:2025)

- Un manejador central convierte cualquier error en una respuesta `application/problem+json` (RFC 9457) sin trazas de pila, rutas internas ni versiones.
- Cada error incluye un identificador de correlación que el usuario puede citar a soporte.
- `unhandledRejection` y `uncaughtException` se registran y el proceso termina; systemd lo reinicia. Nunca se continúa en un estado desconocido.
- Configuración inválida o faltante: la aplicación no arranca (§10.5).
- Apagado ordenado: deja de aceptar peticiones, termina las activas y cierra conexiones.

### 7.9 Registro, monitoreo y alertas (OWASP A09:2025)

- Registros JSON con structlog. Se redactan siempre `password`, `token`, `cookie`, `authorization`, `set-cookie`, `secret` y cualquier campo marcado como sensible.
- Catálogo de eventos de seguridad: `auth.login.ok`, `auth.login.fail`, `auth.mfa.fail`, `authz.denied`, `session.revoked`, `admin.role.changed`, `admin.policy.changed`, `apikey.created`, `apikey.used_from_new_ip`, `export.generated`, `support_access.granted`.
- Alertas por correo desde el inicio: ráfagas de fallos de inicio de sesión, picos de `authz.denied`, cualquier cambio de rol de un administrador, uso de una clave de API desde una IP nueva, fallo de respaldo.
- Retención: registros técnicos 90 días; bitácora de auditoría según la política de la organización (por defecto 5 años, ver §18).
- Hora sincronizada por NTP en todos los equipos para que la secuencia de eventos sea confiable.

### 7.10 Mapa contra OWASP Top 10:2025

| Riesgo | Controles en este plan |
|---|---|
| A01 Control de acceso roto | Permiso obligatorio por ruta (§6.8), autorización por objeto y campo, RLS, 404 entre organizaciones, pruebas de matriz rol por endpoint. |
| A02 Configuración de seguridad incorrecta | Cabeceras y CSP, configuración validada al arrancar, puertos cerrados, errores sin detalles internos, CIS Benchmarks. |
| A03 Fallas en la cadena de suministro de software | Lockfile, espera mínima antes de adoptar versiones nuevas, scripts de instalación bloqueados, Dependabot, CodeQL, SBOM, acciones fijadas por SHA (§11). |
| A04 Fallas criptográficas | TLS 1.3, argon2id, AES-256-GCM con cifrado de sobre, generador criptográfico, secretos fuera del repositorio. |
| A05 Inyección | Consultas parametrizadas, validación con Pydantic, codificación de salida, DOMPurify, protección contra inyección de fórmulas. |
| A06 Diseño inseguro | Modelo de amenazas por funcionalidad, casos de abuso en las historias, reglas de negocio validadas en el servidor. |
| A07 Fallas de autenticación | NIST SP 800-63B-4, MFA, llaves de acceso, límites de tasa, sin enumeración de cuentas. |
| A08 Fallas de integridad de software o datos | Bitácora encadenada por hash, commits firmados, artefactos con procedencia, concurrencia optimista. |
| A09 Fallas de registro y alertas | Catálogo de eventos, alertas, retención definida, registros sin secretos. |
| A10 Manejo incorrecto de condiciones excepcionales | Manejador central, fallar cerrado, tiempos máximos, RFC 9457. |

### 7.11 Verificación con ASVS 5.0.0

La matriz `docs/seguridad/asvs-5.0.md` lista cada requisito de nivel 2 con su estado (cumple, no aplica, pendiente) y la prueba o evidencia que lo respalda. Los capítulos V6 (autenticación), V7 (sesiones) y V8 (autorización) se llevan a nivel 3. La matriz se revisa completa en F6 y antes de cada versión mayor.

---

## 8. Seguridad de la base de datos (RLS)

### 8.1 Roles de PostgreSQL

| Rol | Puede | No puede |
|---|---|---|
| `sto_owner` | Ser dueño del esquema; ejecutar migraciones. | Iniciar sesión desde la aplicación en ejecución. Solo lo usa el proceso de migración. |
| `sto_app` | `SELECT`, `INSERT`, `UPDATE`, `DELETE` sobre tablas de negocio, siempre bajo RLS. | Crear o alterar objetos, saltarse RLS (`NOBYPASSRLS`), modificar o borrar la bitácora. |
| `sto_jobs` | Lo mismo que `sto_app` para los trabajos en segundo plano. | Lo mismo que `sto_app`. |
| `sto_readonly` | Lectura para reportes, bajo RLS. | Escribir. |
| `sto_backup` | Replicación y respaldo (pgBackRest). | Leer datos desde la aplicación. |

Además: `REVOKE ALL ON SCHEMA public FROM PUBLIC`, privilegios por defecto explícitos y ningún rol de aplicación es superusuario.

### 8.2 Aislamiento con RLS

```sql
-- Aislamiento por organización: RESTRICTIVE, ninguna otra política puede ampliarlo.
ALTER TABLE activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE activities FORCE ROW LEVEL SECURITY;   -- aplica incluso al dueño de la tabla

CREATE POLICY tenant_isolation ON activities AS RESTRICTIVE
  USING      (organization_id = current_setting('app.org_id')::uuid)
  WITH CHECK (organization_id = current_setting('app.org_id')::uuid);

-- Alcance dentro de la organización: toda la organización o solo su contrato.
CREATE POLICY scope_access ON activities AS PERMISSIVE
  USING (
    current_setting('app.scope') = 'organization'
    OR contractor_id = nullif(current_setting('app.contractor_id', true), '')::uuid
  );
```

Si la API olvida fijar `app.org_id`, la conversión a `uuid` falla y la consulta no devuelve nada: **falla cerrada**. Toda consulta pasa por un único ayudante que fija el contexto dentro de la transacción:

```python
# apps/api/src/sto_api/db/tenant.py: única puerta de entrada a la base de datos
@asynccontextmanager
async def with_tenant(ctx: RequestContext) -> AsyncIterator[AsyncSession]:
    async with AsyncSession(engine) as session, session.begin():
        await session.execute(
            text("select set_config('app.org_id', :org, true), set_config('app.user_id', :user, true),"
                 " set_config('app.scope', :scope, true), set_config('app.contractor_id', :contractor, true)"),
            {"org": ctx.org_id, "user": ctx.user_id, "scope": ctx.scope, "contractor": ctx.contractor_id or ""},
        )
        yield session
```

El tercer argumento `true` limita los valores a la transacción, lo que además lo hace compatible con PgBouncer en modo transacción. Una regla de ruff (`TID251`, en `apps/api/pyproject.toml`) y una prueba prohíben importar `sqlalchemy` o `psycopg` fuera de `sto_api.db`.

### 8.3 Configuración endurecida

- `listen_addresses = 'localhost'` (o solo la red privada cuando la base esté en otro servidor). Nunca expuesta a internet.
- `pg_hba.conf` con `scram-sha-256` únicamente; sin `trust` ni `md5`. En producción, conexión por socket Unix o TLS.
- `ssl = on` con TLS 1.3 cuando la conexión salga del equipo.
- `log_connections`, `log_disconnections`, registro de sentencias DDL y extensión **pgaudit** para lecturas y escrituras sobre tablas restringidas.
- `statement_timeout` e `idle_in_transaction_session_timeout` por rol.
- Actualizaciones menores aplicadas el mismo mes. Ejemplo de por qué: en febrero de 2026 se corrigió en pgcrypto un desbordamiento de memoria (CVE-2026-2005) que permitía ejecutar código.

### 8.4 Cifrado

| Dónde | Cómo |
|---|---|
| En tránsito | TLS 1.3 entre navegador y proxy; socket local o TLS entre API y base de datos. |
| En reposo (disco) | Disco del servidor cifrado con LUKS; respaldos cifrados (§8.6). |
| En reposo (campo) | AES-256-GCM con cifrado de sobre: una clave de datos por organización, cifrada con una clave maestra que vive fuera de la base (credencial de systemd o gestor de secretos). Se aplica a secretos TOTP, teléfonos y cualquier campo clasificado como restringido. Para buscar sobre campos cifrados se usa un índice ciego con HMAC. |
| Hash | argon2id para contraseñas; SHA-256 para identificadores de sesión y claves de API (secretos de alta entropía). |

### 8.5 Bitácora de auditoría inalterable

```sql
CREATE TABLE audit.events (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  organization_id uuid        NOT NULL,
  occurred_at     timestamptz NOT NULL,
  actor_id        uuid,
  action          text        NOT NULL,
  entity          text        NOT NULL,
  entity_id       uuid,
  before          jsonb,
  after           jsonb,
  prev_hash       bytea       NOT NULL,
  hash            bytea       NOT NULL
);
REVOKE UPDATE, DELETE, TRUNCATE ON audit.events FROM PUBLIC, sto_app, sto_jobs;
```

- Solo se escribe mediante una función `SECURITY DEFINER` con `search_path` fijo, que toma la organización y el actor del contexto de la transacción (no de parámetros que la API pudiera falsear).
- Cada evento guarda el hash del anterior de su organización (`hash = SHA-256(prev_hash ‖ contenido)`), con un bloqueo consultivo por organización para serializar la cadena. Alterar un evento rompe todos los siguientes.
- Un trabajo nocturno verifica la cadena completa y alerta si se rompe.
- La auditoría se escribe en la **misma transacción** que el cambio: no existe un cambio sin su registro.

### 8.6 Respaldos y restauración

- pgBackRest con cifrado del repositorio: respaldo completo semanal, diferencial diario y archivo continuo de WAL para recuperación a un punto en el tiempo.
- Regla 3-2-1: tres copias, dos medios, una fuera del servidor y de su proveedor.
- **Objetivos:** RPO ≤ 15 minutos (datos que se pueden perder), RTO ≤ 4 horas (tiempo para volver a operar).
- Restauración de prueba **mensual** en un entorno aislado, con registro del tiempo real obtenido. Un respaldo que no se ha restaurado no se considera respaldo.
- Los volcados de base de datos nunca se guardan dentro del repositorio ni en carpetas sincronizadas con servicios personales.

### 8.7 Migraciones

- Versionadas, revisadas en el PR y probadas contra una base con datos sintéticos.
- Una migración aplicada no se edita: se corrige con una migración nueva.
- Toda tabla nueva incluye en la misma migración su `organization_id`, su política RLS y su prueba de aislamiento. La CI falla si una tabla del esquema de negocio no tiene RLS habilitado y forzado.

---

## 9. Protección de datos personales

### 9.1 Roles legales

- Cada organización cliente es **Responsable del Tratamiento** de los datos de sus usuarios.
- Quien opere STO Manager como SaaS es **Encargado del Tratamiento** y necesita un contrato de transmisión de datos con cada cliente.
- El operador es Responsable de sus propios datos (contactos comerciales, facturación) y necesita su propia política de tratamiento.

### 9.2 Inventario de datos personales

| Dato | Titular | Finalidad | Clasificación | Retención propuesta | Protección |
|---|---|---|---|---|---|
| Nombre, correo corporativo, cargo, empresa | Usuarios | Acceso y trazabilidad | Confidencial | Vigencia de la cuenta; en la bitácora según su retención | RLS, TLS |
| Teléfono (opcional) | Usuarios | Contacto durante el turno | Confidencial | Vigencia de la cuenta | Cifrado de campo |
| Hash de contraseña, secretos MFA, códigos de recuperación | Usuarios | Autenticación | Restringida | Vigencia de la cuenta | argon2id, cifrado de campo |
| Dirección IP y agente de usuario | Usuarios | Seguridad y auditoría | Confidencial | 12 meses en sesiones; en la bitácora según su retención | Acceso restringido |
| Fotos de evidencia (pueden mostrar personas) | Terceros | Evidencia de avance | Confidencial | Según la política del cliente | Sin EXIF, acceso por permiso |
| Aprobaciones y firmas | Usuarios | Trazabilidad de decisiones | Confidencial | Según la retención de la bitácora | Bitácora encadenada |

### 9.3 Lo que no se recolecta en la versión 1

Números de identificación personal (cédula), datos de salud, datos biométricos, ubicación del dispositivo. Si un cliente los necesitara, primero se hace una evaluación de impacto en privacidad y se registra un ADR.

### 9.4 Principios de la Ley 1581 llevados al producto

| Principio | Implementación |
|---|---|
| Legalidad y finalidad | Cada dato del inventario tiene finalidad declarada; un dato sin finalidad no se agrega. |
| Libertad | Registro de autorización con fecha, versión del aviso de privacidad y medio. |
| Veracidad | El usuario corrige sus datos desde su perfil. |
| Transparencia | Aviso de privacidad y política accesibles desde el inicio de sesión y el perfil. |
| Acceso y circulación restringida | RBAC, RLS, exportaciones auditadas. |
| Seguridad | Todo el §6 al §8. |
| Confidencialidad | Acuerdos con contratistas y personal; acceso de soporte auditado. |

### 9.5 Derechos de los titulares

La administración incluye una bandeja de solicitudes con contador de plazo:

- **Consultas:** respuesta en 10 días hábiles, prorrogables 5 informando el motivo.
- **Reclamos** (corrección, actualización, supresión, revocatoria): 15 días hábiles, prorrogables 8 informando el motivo.
- Exportación de los datos de un titular en formato legible por máquina (preparación para el derecho de portabilidad de la reforma).
- La supresión respeta la obligación legal de conservar la bitácora: se seudonimiza al titular en lugar de romper la cadena de auditoría.

### 9.6 Registro y reporte de incidentes

- Si el operador supera el umbral del Decreto 090 de 2018, inscribe sus bases de datos en el RNBD y reporta allí los reclamos cada semestre.
- **Incidentes que afecten datos personales:** reporte a la SIC a más tardar 15 días hábiles después de que el área encargada tenga conocimiento. Como Encargado, se informa de inmediato al cliente Responsable para que cumpla su propio plazo.
- Runbook de incidentes en `docs/seguridad/runbook-incidentes.md` (ISO/IEC 27035): detectar, contener, erradicar, recuperar, notificar, aprender. Se ensaya una vez por semestre.

### 9.7 Preparación para la reforma (PL 282 de 2026)

El proyecto en trámite busca alinear la ley colombiana con el RGPD europeo. Diseñar desde hoy a ese nivel evita retrabajo:

- Portabilidad: exportación de datos del titular (§9.5).
- Oposición y decisiones automatizadas: el producto no toma decisiones automatizadas sobre personas; si en el futuro se agregan recomendaciones con IA, serán explicables y revisables por una persona.
- Oficial de protección de datos: el modelo de roles admite asignar un responsable de privacidad por organización.
- Responsabilidad demostrada: este documento, el inventario, la bitácora y las pruebas sirven como evidencia.
- Se revisa el avance del trámite cada trimestre.

### 9.8 Datos de prueba

Solo datos sintéticos generados por `apps/api/seeds` (nombres, TAG y actividades inventadas). **Nunca** se usan datos reales de clientes o del empleador, ni siquiera "anonimizados a mano", en local, en pruebas, en capturas de pantalla ni en el repositorio.

---

## 10. Gestión de secretos: regla cero

> **Ningún secreto llega a GitHub. Nunca. Ni en un commit que luego se borre, ni en un comentario, ni en un issue, ni en un registro de la CI.**

### 10.1 Qué cuenta como secreto

Contraseñas, claves de API (propias y de terceros), tokens, cadenas de conexión con contraseña, llaves privadas y certificados, claves de cifrado, archivos `.env`, volcados y respaldos de base de datos, y archivos de configuración del servidor con datos reales.

### 10.2 Controles

| Tipo | Control |
|---|---|
| Preventivo | `.gitignore` completo desde el primer commit (§10.4). |
| Preventivo | `.env.example` con marcadores que **impiden** arrancar si no se reemplazan (§10.5). |
| Preventivo | gitleaks en el gancho de pre-commit con lefthook, sobre los cambios preparados. |
| Preventivo | Protección de push y escaneo de secretos de GitHub activados (verificar en la configuración del repositorio). |
| Detectivo | gitleaks sobre todo el historial en cada PR y cada semana en la CI. |
| Detectivo | Patrón propio para las claves `stok_` (§7.6). |
| Correctivo | Procedimiento de fuga (§10.7). |

Los ganchos locales se pueden saltar con `--no-verify`; por eso la CI y la protección de GitHub son la red de seguridad final.

### 10.3 Dónde viven los secretos

- **Local:** archivo `.env` fuera del control de versiones, con permisos `600`.
- **CI:** secretos cifrados de GitHub Actions, por entorno, con el mínimo alcance. Las pruebas usan credenciales efímeras de una base creada en la misma ejecución.
- **Producción:** credenciales cifradas de systemd (`systemd-creds encrypt` y `LoadCredentialEncrypted=`), que el proceso lee desde `$CREDENTIALS_DIRECTORY`. Alternativa si crece el equipo: SOPS con age en un repositorio privado de operaciones, o un gestor como Infisical o Vault.
- Secretos distintos por entorno. Nunca se reutiliza un secreto de local en producción.
- Rotación: claves de cifrado de campo anual (con re-cifrado), credenciales de base de datos cada 6 meses, y de inmediato ante cualquier sospecha.

### 10.4 `.gitignore` mínimo

```gitignore
# Secretos y configuración local
.env
.env.*
!.env.example
*.pem
*.key
*.p12
*.pfx
*.crt
id_rsa*
id_ed25519*
secrets/
infra/local/certs/

# Datos: nunca en el repositorio
*.dump
*.sql.gz
*.backup
backups/
uploads/
storage/

# Generados
node_modules/
dist/
coverage/
playwright-report/
*.log
.DS_Store
```

### 10.5 Validación de configuración al arrancar

```dotenv
# .env.example: copie como .env y reemplace cada valor. NUNCA suba .env.
# Los valores CAMBIAR hacen que la aplicación se niegue a arrancar a propósito.
APP_ENV=development
APP_ORIGIN=https://sto.localhost:5443
DATABASE_URL=postgres://sto_app:CAMBIAR@127.0.0.1:5432/sto_manager
DATABASE_MIGRATOR_URL=postgres://sto_owner:CAMBIAR@127.0.0.1:5432/sto_manager
HMAC_KEY=CAMBIAR_32_bytes_aleatorios_en_base64
FIELD_ENCRYPTION_KEK=CAMBIAR_32_bytes_aleatorios_en_base64
SMTP_URL=smtp://127.0.0.1:1025
```

```python
# apps/api/src/sto_api/config.py
class Settings(BaseModel):
    model_config = ConfigDict(frozen=True, extra="ignore", hide_input_in_errors=True)

    app_env: AppEnv                      # development | test | production
    app_origin: str
    db_app_password: SecretStr = Field(min_length=16)
    hmac_key: bytes = Field(repr=False)  # base64 de al menos 32 bytes
    field_encryption_kek: bytes = Field(repr=False)
    # ...
# Antes de validar, load_config rechaza cualquier valor que contenga CAMBIAR.
# El mensaje de error nombra la variable, nunca imprime su valor.
```

### 10.6 Prohibiciones explícitas

- Imprimir secretos en registros, errores, mensajes de commit o salidas de la CI.
- Pegar secretos en issues, PR, chats o documentos compartidos.
- Incluir credenciales en URL de clonado o en `docker-compose.yml`.
- Usar la misma contraseña de base de datos en dos entornos.

### 10.7 Si un secreto se filtra

1. **Revocar y rotar el secreto de inmediato.** Es lo primero, antes de limpiar nada.
2. Revisar los registros del proveedor o del sistema para detectar uso indebido.
3. Eliminarlo del historial con `git filter-repo` y avisar a quien tenga clones. Se asume que ya fue copiado: los bots recorren los repositorios públicos en minutos.
4. Registrar el incidente; si afecta datos personales, aplicar §9.6.
5. Agregar una regla o prueba que habría evitado la fuga.

---

## 11. Repositorio GitHub y cadena de suministro

### 11.1 Visibilidad: decisión urgente

El repositorio `sto-manager` hoy es **público** y ya contiene el plan y la base de F0.

| Opción | A favor | En contra |
|---|---|---|
| Privado (recomendado si será un producto comercial) | La arquitectura, las reglas de negocio y cualquier error quedan fuera de la vista pública. | Algunas herramientas nativas de GitHub (escaneo de código y de secretos) pueden requerir plan de pago en repositorios privados; se compensan con gitleaks, Semgrep y OSV-Scanner en la CI. |
| Público | Las herramientas de seguridad de GitHub son gratuitas. | Todo descuido es visible al instante y el código de un producto comercial queda expuesto. |

Si se mantiene público, todos los controles del §10 y del §11 son obligatorios **desde el primer commit**.

### 11.2 Reglas de la rama `main`

Se activan justo después del primer commit (antes no hay rama que proteger):

- Cambios solo mediante pull request, con todos los chequeos de la CI en verde.
- Sin `force push` ni borrado de la rama.
- Commits firmados (SSH o GPG) e historial lineal.
- `CODEOWNERS` sobre `apps/api/src/sto_api/db/`, `apps/api/src/sto_api/http/authorization.py`, `.github/` e `infra/`.
- Commits con formato Conventional Commits y versiones con SemVer.
- **Regla para el asistente:** ningún `push` se hace sin la confirmación explícita del propietario, después de mostrarle un resumen de los cambios.

### 11.3 Flujos de CI

| Flujo | Contenido | Cuándo |
|---|---|---|
| `ci.yml` | Instalación con lockfiles congelados y scripts bloqueados, lint, tipos y pruebas de la web y de la API (ruff, mypy, pytest), pruebas con PostgreSQL 19 real, compilación | Cada PR y push |
| `security.yml` | gitleaks sobre historial (con un canario que comprueba que la configuración detecta), pnpm audit, pip-audit y bandit sobre la API, y revisión de dependencias del PR y CodeQL cuando el repositorio es público (ADR-010) | Cada PR y cada semana |
| `zap.yml` | OWASP ZAP en modo línea base contra la aplicación levantada en la CI | Semanal y antes de liberar (desde F6) |
| `release.yml` | Compilación, SBOM CycloneDX, atestación de procedencia del artefacto | Al etiquetar una versión (desde F7) |

Todas las acciones se fijan por SHA completo, no por etiqueta. Cada flujo declara `permissions: contents: read` por defecto y amplía solo lo indispensable.

### 11.4 Política de dependencias

- Lockfiles versionados (`pnpm-lock.yaml` y `apps/api/uv.lock`); la CI instala con `--frozen-lockfile` y `uv sync --frozen`.
- Scripts de instalación bloqueados por defecto en pnpm (`allowBuilds`). En Python se prefieren paquetes con ruedas binarias (`psycopg[binary]`, `argon2-cffi`), que no ejecutan código al instalarse.
- Espera mínima de 7 días antes de adoptar una versión recién publicada (`minimumReleaseAge` de pnpm y `exclude-newer = "7 days"` de uv), como defensa contra paquetes comprometidos que se retiran en pocas horas.
- Dependabot semanal para npm, uv, GitHub Actions y Docker, agrupado por ecosistema.
- Antes de agregar un paquete: ¿se puede hacer en menos de 50 líneas propias? ¿Tiene mantenimiento activo y más de un mantenedor? ¿Qué permisos y dependencias transitivas trae? La respuesta queda en el PR.
- OpenSSF Scorecard sobre el propio repositorio para medir el avance.
- `SECURITY.md` explica cómo reportar vulnerabilidades de forma privada.

---

## 12. Entornos: local y servidor Linux

### 12.1 Local

- Node.js 26 según `.node-version` y pnpm 12 para la web; Python 3.14 y uv para la API (uv instala la versión de Python que pide `.python-version`).
- En Windows, se trabaja dentro de **WSL2 con Ubuntu** para tener paridad con el servidor Linux (rutas, permisos, sockets). Además, el controlador asíncrono de PostgreSQL no funciona con el ciclo de eventos por defecto de Windows.
- `infra/local/docker-compose.yml` levanta PostgreSQL 19, Mailpit (correos de prueba) y ClamAV, **publicados solo en 127.0.0.1**, nunca en `0.0.0.0`.
- HTTPS local con mkcert en `https://sto.localhost:5443`, para que las cookies `__Host-` y las cabeceras se comporten igual que en producción.
- `pnpm db:reset` recrea la base con roles, RLS y datos sintéticos.
- `pnpm dev` levanta API y web con recarga en caliente.

### 12.2 Servidor Linux de producción

| Área | Medida |
|---|---|
| Sistema | Ubuntu Server LTS vigente, con actualizaciones de seguridad automáticas y reinicio programado. |
| Acceso | SSH solo con llave, sin contraseña ni acceso directo de root; puerto y origen restringidos; CrowdSec o fail2ban. |
| Red | Cortafuegos (nftables o ufw): entrada solo 443 y 80 (este último solo redirige); 22 restringido. |
| Proxy | Caddy con TLS automático, HSTS, límites de tamaño y tiempo. |
| Aplicación | Usuario de sistema sin shell; servicio systemd con `NoNewPrivileges`, `ProtectSystem=strict`, `ProtectHome`, `PrivateTmp`, `ReadWritePaths` mínimos y credenciales cifradas. |
| Base de datos | PostgreSQL en el mismo servidor al inicio, solo por socket local; en otro servidor de red privada cuando crezca. |
| Disco | Cifrado con LUKS; evidencias y respaldos fuera de la raíz web. |
| Respaldos | pgBackRest hacia almacenamiento externo cifrado (§8.6). |
| Monitoreo | Disponibilidad, métricas del sistema y de PostgreSQL, espacio en disco, vencimiento de certificados, alertas por correo. Si se usa la herramienta de monitoreo llamada Prometheus, documentar que no es el Prometheus de mantenimiento, para no confundir. |
| Auditoría del sistema | auditd y registros enviados fuera del servidor. |
| Línea base | CIS Benchmark del sistema operativo y de PostgreSQL, verificado con una herramienta como Lynis. |
| Ubicación | El país del servidor define si hay transmisión internacional de datos (§9.1); se decide antes de F7 (§18). |

### 12.3 Despliegue

- Al principio, un script de despliegue versionado en `infra/deploy/` (sin secretos): sube el artefacto compilado, ejecuta migraciones con `sto_owner` y reinicia el servicio.
- Después, despliegue desde GitHub Actions con un entorno protegido que exige aprobación manual.
- Cada despliegue queda registrado (versión, quién, cuándo) y tiene procedimiento de reversión probado.

---

## 13. Calidad, pruebas y definición de terminado

### 13.1 Requisitos no funcionales (ISO/IEC 25010:2023)

| Característica | Requisito medible |
|---|---|
| Seguridad | ASVS 5.0 nivel 2 cumplido; cero hallazgos altos o críticos abiertos al liberar. |
| Eficiencia de desempeño | API con p95 < 300 ms para 50 usuarios simultáneos; Gantt de 5.000 actividades fluido gracias a virtualización. |
| Fiabilidad | Disponibilidad mensual ≥ 99,5 % en la versión 1; RPO ≤ 15 min; RTO ≤ 4 h. |
| Capacidad de interacción | WCAG 2.2 AA; responsive de 360 a 2560 px; objetivos táctiles ≥ 44 px. |
| Mantenibilidad | Cobertura de pruebas ≥ 80 % general y ≥ 95 % en autorización, RLS y motor CPM; un ADR por decisión relevante. |
| Compatibilidad | Versiones de los últimos dos años de Chrome, Edge, Firefox y Safari. |
| Flexibilidad | Mismo artefacto en local y producción; diferencias solo por configuración. |

### 13.2 Estrategia de pruebas

| Tipo | Herramienta | Qué cubre | Cuándo |
|---|---|---|---|
| Unitarias | pytest (API), Vitest (web) | Dominio, motor CPM, reglas de edición | Cada commit |
| Integración con base de datos | pytest y PostgreSQL real | RLS, migraciones, bitácora | Cada PR |
| Matriz de autorización | pytest con el cliente ASGI de httpx | Cada ruta por cada rol devuelve el código esperado | Cada PR |
| Aislamiento entre organizaciones | pytest | La organización A nunca lee, cuenta, edita ni exporta datos de B | Cada PR |
| De extremo a extremo | Playwright | Flujos críticos en escritorio y móvil | Cada PR (humo) y cada noche (completo) |
| Accesibilidad | axe-core con Playwright | Criterios automatizables de WCAG 2.2 A y AA | Cada PR |
| Análisis estático | CodeQL (JavaScript y Python), bandit, ruff con reglas de seguridad, ESLint con reglas de seguridad | Patrones inseguros | Cada PR |
| Secretos | gitleaks | Cambios e historial | Pre-commit, cada PR y semanal |
| Dependencias | Dependabot, pnpm audit, pip-audit, revisión de dependencias del PR | Vulnerabilidades y licencias | Cada PR y semanal |
| Dinámico | OWASP ZAP | Cabeceras, cookies, errores expuestos | Semanal y antes de liberar |
| Carga | k6 | p95 y concurrencia | Antes de liberar |

### 13.3 Definición de terminado de un PR

- [ ] Pruebas nuevas o actualizadas, y CI en verde.
- [ ] Toda ruta nueva declara su permiso y aparece en la matriz de autorización.
- [ ] Toda tabla nueva tiene `organization_id`, RLS forzado y prueba de aislamiento.
- [ ] Entradas validadas con esquema; sin SQL concatenado.
- [ ] Cambios relevantes escriben en la bitácora.
- [ ] Sin secretos, datos reales ni volcados en el diff.
- [ ] Si agrega datos personales, el inventario (§9.2) está actualizado.
- [ ] Si agrega una dependencia, su justificación está en el PR.
- [ ] Interfaz revisada en 360 px, 768 px y 1440 px, con teclado y con lector de pantalla en los flujos tocados.
- [ ] Textos de interfaz revisados contra §14.11.
- [ ] Si cambia una decisión de arquitectura, hay ADR.

---

## 14. Premisas de diseño de interfaz

### 14.1 Concepto: sala de control

La identidad visual sale del mundo real de una parada: la **sala de control** de la refinería y los **planos de ingeniería**. Dos referencias concretas guían las decisiones:

- **ANSI/ISA-101 (interfaces de alto desempeño):** en una sala de control bien diseñada lo normal se ve en gris y el color se reserva para lo anormal. Así, el ojo encuentra la desviación sin buscarla. En STO Manager, **una tarea que avanza según el plan no tiene color; una que se desvía sí.** Lo completado se atenúa, no se celebra en verde.
- **Planos P&ID e ISA-5.1:** líneas de proceso con dirección de flujo, símbolos de equipos y códigos TAG. La ruta crítica se dibuja como una línea de proceso; los equipos se identifican por su TAG.

"Futurista" aquí no significa neón ni vidrio esmerilado: significa una consola de control precisa, densa cuando hace falta y silenciosa el resto del tiempo.

### 14.2 Lo que no se hará

Estos recursos aparecen en la mayoría de interfaces generadas o de plantilla y harían que STO Manager se viera como cualquier otro producto:

- Fondo crema con tipografía serif de contraste y acento terracota.
- Fondo casi negro con un único acento verde ácido o neón.
- Contenido partido en tarjetas redondeadas idénticas, con la misma sombra gris suave y degradados decorativos.
- Fila de indicadores con número grande, etiqueta pequeña y flecha de tendencia como portada del inicio.
- Etiquetas en MAYÚSCULAS con espaciado amplio sobre cada sección.
- Metadatos unidos con puntos medios ("A · B · C") y botones con flecha agregada al texto.
- Tipografía monoespaciada para etiquetas pequeñas de datos.
- Vidrio esmerilado, brillos de neón, iconos emoji.
- Numeración "01 / 02 / 03" sobre contenido que no es una secuencia.

### 14.3 Color

Dos temas con propósito: **Turno noche** (predeterminado, para salas de control y uso prolongado) y **Campo** (alto contraste para tableta bajo el sol). Ambos cumplen contraste AA verificado.

**Tema Turno noche**

| Token | Nombre | Valor | Uso |
|---|---|---|---|
| `--bg` | Grafito profundo | `#161E29` | Fondo |
| `--surface-1` | Acero | `#1F2935` | Paneles |
| `--surface-2` | Acero claro | `#2A3644` | Elementos elevados, fila seleccionada |
| `--line` | Línea de plano | `#3A4757` | Bordes y rejillas |
| `--text` | Niebla | `#E2E8EF` | Texto principal |
| `--text-muted` | Ceniza | `#98A5B5` | Texto secundario (contraste mínimo 4,9:1, sobre Acero claro) |
| `--interact` | Cian instrumento | `#5BD0E3` | Foco, selección y enlaces. Solo interacción, nunca estado. |
| `--baseline` | Violeta línea base | `#A996FF` | Lo planeado y la línea base |
| `--state-critical` | Rojo disparo | `#FF7077` | Vencido, bloqueado, impacto en ruta crítica |
| `--state-warning` | Ámbar precaución | `#F4B740` | En riesgo, por vencer |
| `--state-released` | Verde liberado | `#4CC38A` | Solo eventos de liberación o aprobación, nunca "todo normal" |

**Tema Campo**

| Token | Valor |
|---|---|
| `--bg` | `#EDF0F3` |
| `--surface-1` | `#FFFFFF` |
| `--surface-2` | `#F4F6F8` |
| `--line` | `#C5CDD6` |
| `--text` | `#121C28` |
| `--text-muted` | `#4A5868` |
| `--interact` | `#00788A` |
| `--baseline` | `#5B45D6` |
| `--state-critical` | `#C4242C` |
| `--state-warning` | `#8A5800` (texto) y `#F4B740` (relleno) |
| `--state-released` | `#1F7A4D` |

Reglas de color:

- El estado nunca se comunica solo con color: siempre forma más texto más color (cuadrado = crítico, triángulo = precaución, círculo = informativo), como en las alarmas de ISA-101. Funciona para personas con daltonismo y en pantallas de baja calidad.
- El cian de interacción no se usa para estados, y los colores de estado no se usan para decorar.
- Nada de degradados decorativos.

### 14.4 Tipografía

| Familia | Rol | Por qué |
|---|---|---|
| **Saira** (variable: ancho 50–125, peso 100–900, licencia OFL) | Títulos, navegación, cifras, tablas y Gantt | Su eje de ancho permite tablas densas en versión estrecha y el contador del Riel H en versión ancha, con una sola familia de carácter técnico. |
| **Atkinson Hyperlegible Next** (variable, licencia OFL) | Texto corrido, formularios, descripciones largas | Diseñada para máxima legibilidad; distingue bien caracteres parecidos (1, l, I; 0, O), clave al leer TAG y cifras en campo. |

Escala tipográfica (de la escala clásica de *The Elements of Typographic Style*), con `clamp()` para pantallas pequeñas:

| Tamaño | Uso | Ajustes |
|---|---|---|
| 72 px | Contador de horas del Riel H, solo en la vista de evento | Saira, ancho 112, peso 600, cifras tabulares |
| 36 px | Título de vista | Saira, ancho 100, peso 600 |
| 24 px | Encabezado de sección | Saira, ancho 100, peso 500 |
| 18 px | Subencabezado, título del inspector | Saira, ancho 100, peso 500 |
| 16 px | Texto base y formularios | Atkinson Hyperlegible Next 400, interlineado 1,5 |
| 14 px | Tablas densas y Gantt | Saira, ancho 87,5, peso 400, cifras tabulares |
| 12 px | Notas y metadatos (mínimo absoluto) | Atkinson Hyperlegible Next 400 |

- Texto en tipo oración siempre. Los TAG de equipos conservan su forma propia (V-1201).
- Líneas de texto corrido de máximo 72 caracteres.
- Fuentes alojadas en el propio servidor en formato WOFF2.
- Verificado en F0: ambas familias incluyen cifras tabulares (`tnum`), así que `font-variant-numeric: tabular-nums` funciona en tablas y contadores.

### 14.5 Espacio, forma y profundidad

- Unidad base de 4 px; escala 4, 8, 12, 16, 24, 32, 48, 64.
- La forma comunica jerarquía:

| Nivel | Forma |
|---|---|
| Datos (celdas, filas, barras del Gantt) | Esquinas rectas |
| Controles (botones, campos) | Radio de 4 px |
| Paneles de primer nivel (inspector, Riel H) | Un chaflán de 10 px en la esquina superior, como una placa de identificación de equipo |
| Indicadores de estado | Forma geométrica según severidad (§14.3) |

- Sin sombras grises uniformes. La profundidad se expresa con tres escalones de luminancia de superficie y líneas de 1 px.
- Iconos de trazo de 1,5 px: base Lucide (licencia MIT) y un juego propio derivado de símbolos P&ID para equipos (recipiente, intercambiador, torre, horno, bomba, válvula).

### 14.6 Disposición y estructuras

Consola de tres zonas: **navegación** a la izquierda, **lienzo de trabajo** al centro, **inspector** a la derecha con el detalle del objeto elegido. Sobre todas, el **Riel H**. El contenido se alinea a la izquierda; las cifras, a la derecha en tablas.

Escritorio (1440 px o más), centro de mando:

```
┌──────────────────────────────────────────────────────────────────────────┐
│ Riel H   T-26 sem ......... T-1 sem │ H0 ═════════▶ ahora H+38 ══ H+480  │
├────────┬──────────────────────────────────────────────┬──────────────────┤
│ Navega-│ Desviaciones activas, por impacto en la ruta │ Inspector        │
│ ción   │ crítica                                      │                  │
│        │  ■ Horno H-101: soldadura retrasada 14 h Ana │ Hito: entrega de │
│        │  ▲ Torre T-201: permiso pendiente       Luis │ equipos          │
│        │  ▲ Paquete 4: andamio sin liberar      Marta │ Responsable      │
│        │ ──────────────────────────────────────────── │ Evidencias (3)   │
│        │ Avance por frente: barras en gris si van en  │ Historial        │
│        │ plan; con color solo si se desvían           │                  │
└────────┴──────────────────────────────────────────────┴──────────────────┘
```

Tableta (768 a 1439 px): la navegación se reduce a iconos con nombre al pasar o enfocar; el inspector se abre como panel sobre el lienzo.

Móvil (360 a 767 px):

```
┌────────────────────────────┐
│ H+38 de 480    2 críticas  │  Riel H compacto; al tocarlo se expande
├────────────────────────────┤
│ ■ Horno H-101: soldadura   │
│   retrasada 14 h       Ana │
│ ▲ Torre T-201: permiso     │
│   pendiente           Luis │
│ ...                        │
├────────────────────────────┤
│ Inicio  Programa  Avance  ⋯│  Barra inferior: 3 destinos y "Más"
└────────────────────────────┘
```

El inicio **no** abre con una fila de indicadores: abre con el Riel H y la lista de desviaciones, porque en una parada la pregunta es qué se está desviando, no cuántas tareas hay.

### 14.7 Elemento distintivo: el Riel H

Es el único lugar donde el diseño se permite audacia; todo lo demás es sobrio.

- Banda horizontal persistente que muestra **todo el evento** en una escala doble: la preparación en semanas antes del inicio (T-52 … T-1) y la ejecución en horas desde H0 (H0 … H+480). H0 lo define cada organización (por ejemplo, la entrega de la planta a mantenimiento).
- La **ruta crítica** se dibuja como una línea de proceso P&ID con flechas de flujo. Va en tono neutro mientras está en plan y cambia a ámbar o rojo solo en los tramos desviados.
- Los hitos son marcas con la forma de su estado; al seleccionarlos, el lienzo se filtra a lo relacionado.
- La marca "ahora" avanza en tiempo real. En la vista de evento, el contador de horas usa Saira ancha a 72 px.
- Accesible: es una región con nombre, navegable con teclado (flechas entre hitos) y con un resumen textual equivalente para lectores de pantalla.

### 14.8 Movimiento

- Un solo momento orquestado: al abrir una parada, el Riel H traza la ruta crítica desde H0 hasta "ahora" en unos 600 ms y queda quieto.
- El resto del movimiento responde a acciones: abrir el inspector (160 ms), expandir una fila, confirmar un guardado.
- Sin animaciones de entrada por sección ni efectos de desplazamiento.
- Con `prefers-reduced-motion`, el trazo aparece completo de inmediato.

### 14.9 Responsive y táctil

- Puntos de quiebre: 360, 768, 1024, 1440 y 1920 px.
- Objetivos táctiles de 44 × 44 px como mínimo; en el tema Campo, 48 × 48 px (uso con guantes).
- Gestos en el Gantt: pellizcar para acercar, arrastrar para desplazar, presión larga para abrir el inspector. **Todo gesto tiene alternativa** con botón y teclado, y toda barra que se arrastra también se edita con campos (WCAG 2.5.7).
- Las tablas en móvil no se encogen: se transforman en listas con los tres campos más importantes y el resto en el inspector.

### 14.10 Accesibilidad (WCAG 2.2 AA)

- Contraste AA (4,5:1 o más) verificado para todo color de texto sobre todas las superficies de ambos temas; el script de verificación vive en `packages/ui` y corre en la CI.
- Foco visible: anillo de 2 px en el color de interacción con 2 px de separación; el Riel H y la barra inferior nunca tapan el elemento enfocado (2.4.11, con `scroll-padding`).
- Tamaño de objetivo (2.5.8), arrastre con alternativa (2.5.7), sin reingreso de datos ya dados en el mismo flujo (3.3.7).
- Autenticación accesible (3.3.8): se puede pegar la contraseña, funcionan los gestores de contraseñas y las llaves de acceso.
- Navegación completa por teclado, regiones con nombre y anuncios de cambios en vivo para lectores de pantalla.

### 14.11 Redacción de la interfaz

- Tratamiento de **usted**, registro profesional habitual en el sector en Colombia (confirmar en §18).
- Voz activa y tipo oración. Las cosas se nombran como las conoce el usuario: "frente", "hito", "línea base", no términos internos del sistema.
- Una acción conserva su nombre en todo el flujo: el botón "Aprobar línea base" produce el aviso "Línea base aprobada".
- Los errores dicen qué pasó y cómo resolverlo, sin disculpas ni vaguedades.

| Situación | Texto |
|---|---|
| Guardar | Botón "Guardar cambios"; aviso "Cambios guardados" |
| Sin permiso | "No tiene permiso para editar actividades del frente Hornos. Pídalo al administrador de su organización." |
| Conflicto de edición | "Luis cambió esta actividad hace 2 minutos. Revise su versión antes de guardar." |
| Objeto inexistente o ajeno | "No encontramos esta parada. Revise el enlace o vuelva al portafolio." |
| Vacío | "Esta parada aún no tiene hitos. Cargue la plantilla de su organización o cree el primero." |
| Sesión vencida | "Su sesión terminó por inactividad. Inicie sesión para continuar donde iba." |

### 14.12 Revisión del plan de diseño contra la solicitud

El primer borrador se revisó buscando lo que saldría igual para cualquier aplicación parecida, y se cambió:

1. **Primer impulso:** fondo casi negro, cian neón y tarjetas de vidrio con degradados. Es el "futurista genérico". **Cambio:** grafito azulado con la lógica de ISA-101 (gris normal, color solo para la anomalía), sin vidrio ni degradados.
2. **Primer impulso:** inicio con una cuadrícula de indicadores idénticos. **Cambio:** el inicio abre con el Riel H y la lista de desviaciones, que responden la pregunta central de §1.3.
3. **Primer impulso:** una sans geométrica de moda y monoespaciada para los datos. **Cambio:** Saira (cuyo eje de ancho resuelve densidad y presencia con una sola familia) y Atkinson Hyperlegible Next (legibilidad en campo), con cifras tabulares en lugar de monoespaciada.
4. **Primer impulso:** etiquetas en mayúsculas sobre cada sección y el mismo radio en todo. **Cambio:** tipo oración, jerarquía por tamaño y ancho tipográfico, y forma según el nivel del elemento (§14.5).

---

## 15. Vista de administración

Accesible solo con permisos `admin.*`, servida en un paquete de código separado (§6.6) y con reautenticación para las acciones marcadas.

| Sección | Qué permite | Salvaguardas |
|---|---|---|
| Usuarios e invitaciones | Invitar, suspender, reactivar, asignar roles y alcance (paradas, frentes, contrato) | No dejar la organización sin un administrador con MFA; toda acción auditada |
| Roles y permisos | Ver la matriz, clonar roles del sistema y crear roles propios | Los roles del sistema no se editan; nadie otorga lo que no tiene; reautenticación |
| Políticas de seguridad | MFA obligatoria por rol, tiempos de sesión (dentro de topes), IP permitidas, tamaño de archivos | Vista previa del impacto ("12 usuarios deberán configurar MFA"); reautenticación |
| Sesiones activas | Ver y cerrar sesiones de cualquier usuario | Auditado |
| Claves de API | Crear con alcance y vencimiento, revocar, ver último uso | Secreto visible una sola vez; reautenticación |
| Bitácora de auditoría | Filtrar por actor, acción, entidad y fecha; verificar la cadena; exportar | Exportación firmada con hash y reautenticación |
| Personalización | Nombre, logo, tema por defecto, terminología (por ejemplo, "parada" o "turnaround"), definición de H0 | Vista previa antes de aplicar |
| Fases y plantillas de hitos | Fases del evento, hitos en T-semanas, responsables por defecto | Versionadas; cambiar una plantilla no altera paradas en curso |
| Catálogos | Plantas, unidades, equipos, disciplinas, contratistas, frentes, estados | Lo usado no se borra, se inactiva |
| Campos personalizados | Campos adicionales en actividades, órdenes y riesgos | Tipados y validados; marcados si contienen datos personales |
| Privacidad | Bandeja de solicitudes de titulares con plazos, versiones del aviso y la política, retención | Contadores de días hábiles; auditado |
| Acceso de soporte | Conceder al operador acceso temporal y de solo lectura | Máximo 24 horas, revocable, visible en la bitácora |

La **consola de plataforma** (rol Operador de plataforma) es una aplicación aparte dentro del mismo sistema: organizaciones, planes, estado de respaldos, versiones y salud. No muestra datos de negocio de los clientes.

---

## 16. Hoja de ruta por fases

Las fases son secuenciales; cada una tiene criterios de salida que se deben cumplir antes de pasar a la siguiente. Las duraciones son una estimación gruesa suponiendo unas 12 horas semanales y se recalibran al cerrar F1.

| Fase | Contenido | Criterios de salida | Semanas |
|---|---|---|---|
| F0 Fundaciones | Monorepo, `.gitignore`, `.env.example`, gitleaks con lefthook, CI básica, Docker Compose local, HTTPS con mkcert, ADR 001 a 008, modelo de amenazas v1, `SECURITY.md`, reglas de `main`. Backend migrado a Python con la ADR-011 (F0b) | CI en verde. Un secreto falso en una rama local desechable es bloqueado por el gancho y por la CI (sin hacer push). `pnpm dev` levanta todo con HTTPS. | 2 |
| F1 Identidad y acceso | Inicio de sesión, invitaciones, MFA (TOTP y llaves de acceso), sesiones, recuperación, catálogo de permisos, roles, RLS, bitácora encadenada, límites de tasa | Matriz rol por endpoint en verde. Pruebas de aislamiento entre dos organizaciones en verde. Capítulos V6, V7 y V8 de ASVS revisados. | 4 |
| F2 Sistema de diseño y estructura | Tokens, dos temas, fuentes alojadas, componentes base (botón, campo, tabla virtualizada, inspector, navegación), Riel H estático, disposición responsive | axe sin errores; revisión en 360, 768 y 1440 px; contraste AA verificado. | 3 |
| F3 Administración | Todo el §15 | Cada acción administrativa auditada y cubierta por prueba; imposible dejar la organización sin administrador. | 3 |
| F4 Núcleo de dominio | Plantas, unidades, equipos, paradas, fases, hitos en T-semanas, alcance, importación desde Excel, compromisos, riesgos, documentos | Importación de 5.000 filas sintéticas con informe de errores; evidencias con antivirus y sin EXIF. | 5 |
| F5 Programación y avance | EDT/WBS, actividades, dependencias, CPM, línea base y solicitudes de cambio, reporte por turno, curva S, Riel H en vivo, exportaciones, lectura para Power BI | CPM validado contra casos de referencia; Gantt de 5.000 actividades fluido; exportaciones sin inyección de fórmulas. | 6 |
| F6 Endurecimiento | Matriz ASVS nivel 2 completa, OWASP ZAP, pruebas de carga, revisión de privacidad, simulacro de incidente y de restauración | Cero hallazgos altos o críticos; restauración dentro del RTO. | 3 |
| F7 Despliegue Linux | Servidor endurecido, Caddy, systemd, PostgreSQL, pgBackRest externo, monitoreo, runbooks, procedimiento de reversión | Despliegue y reversión ensayados; primera restauración desde el respaldo externo. | 2 |
| F8 Evolución | Integración con Prometheus (API STO), SSO con OpenID Connect (por ejemplo, Microsoft Entra ID), trabajo sin conexión para campo, modo "pantalla de sala" de solo lectura, otros idiomas | Cada funcionalidad entra con su propio modelo de amenazas. | — |

Total estimado hasta producción: unas 28 semanas (alrededor de 7 meses).

**Primeros pasos de F0 (ya ejecutados, salvo los puntos 1 y 3, que dependen de usted en GitHub):**

1. Decidir la visibilidad del repositorio (§11.1).
2. Primer commit con `README.md`, este documento, `.gitignore`, `.env.example`, `SECURITY.md`, `.node-version` y `.python-version`.
3. Activar las reglas de `main`, el escaneo de secretos y Dependabot.
4. Esqueleto del monorepo con CI en verde.

---

## 17. Riesgos del proyecto

| Riesgo | Probabilidad | Impacto | Respuesta |
|---|---|---|---|
| El alcance supera la capacidad de una persona | Alta | Alto | MVP estricto, criterios de salida por fase, recortar antes que alargar. |
| Fuga de un secreto en un repositorio público | Media | Crítico | Todo el §10; decidir visibilidad en F0. |
| Paquete npm o PyPI comprometido | Media | Alto | Política del §11.4. |
| Uso de datos reales de clientes o del empleador en desarrollo | Media | Crítico | Solo datos sintéticos (§9.8); revisión en cada PR. |
| Falla de aislamiento entre organizaciones | Baja | Crítico | RLS forzado y pruebas cruzadas en cada PR. |
| Complejidad del motor CPM y calendarios | Media | Medio | Paquete puro con casos de referencia; reutilizar lo aprendido en el Project Planner. |
| Cambio regulatorio (reforma de la Ley 1581) | Media | Medio | Diseño a nivel RGPD; revisión trimestral del trámite. |
| Pérdida de datos | Baja | Crítico | Respaldos externos y restauración mensual probada. |
| Compatibilidad de extensiones con PostgreSQL 19 | Baja | Medio | Verificar pgaudit y pgBackRest antes de F7; plan B con 18.x. |

---

## 18. Decisiones pendientes

| # | Decisión | Recomendación | Si se elige otra cosa |
|---|---|---|---|
| 1 | Visibilidad del repositorio | Privado si será producto comercial | Si sigue público, todos los controles aplican desde el primer commit |
| 2 | Lenguaje del backend | Python (FastAPI), decidido el 14 de diciembre de 2026 (ADR-011) | Volver a Node implicaría reescribir la API; la web no cambia |
| 3 | Biblioteca web | React con Vite | SvelteKit es viable; cambia §4.2 y parte de F2 |
| 4 | Tratamiento en la interfaz | Usted | Cambiar a tú solo afecta textos |
| 5 | Idioma del código | Inglés en código y base de datos; español en interfaz y documentos | Todo en español también funciona si se decide antes de F0 |
| 6 | Versión de PostgreSQL | 19 | 18.x reduce riesgo de extensiones, pero obliga a una migración mayor más pronto |
| 7 | País y proveedor del servidor | Colombia o un país con nivel adecuado de protección | Define si hay transmisión internacional de datos |
| 8 | Retención de la bitácora | 5 años por defecto, configurable | Afecta almacenamiento y la respuesta a solicitudes de supresión |
| 9 | Proveedor de correo transaccional | Uno que permita SPF, DKIM y DMARC con el dominio propio | Sin ellos, las invitaciones caen en spam o se pueden suplantar |

---

## 19. Glosario

| Término | Significado |
|---|---|
| STO | *Shutdown, turnaround, outage*: parada de planta para mantenimiento mayor. |
| H0 | Hora cero del evento; la define cada organización. |
| T-semanas | Semanas antes del inicio del evento, usadas para los hitos de preparación. |
| CPM | Método de la ruta crítica. |
| EDT o WBS | Estructura de desglose del trabajo. |
| Línea base | Versión aprobada del programa contra la que se mide el avance. |
| TAG | Código que identifica un equipo en planta (por ejemplo, V-1201). |
| RLS | Seguridad a nivel de fila de PostgreSQL. |
| RBAC | Control de acceso basado en roles. |
| MFA | Autenticación de múltiples factores. |
| ASVS | Estándar de verificación de seguridad de aplicaciones de OWASP. |
| SBOM | Lista de materiales del software (componentes y versiones). |
| RPO y RTO | Datos máximos que se pueden perder y tiempo máximo para volver a operar. |
| CSP | Política de seguridad de contenido del navegador. |
| Inquilino | Organización cliente aislada dentro del SaaS. |

---

## 20. Referencias

- OWASP Top 10:2025: https://owasp.org/Top10/2025/
- OWASP ASVS 5.0.0: https://github.com/OWASP/ASVS
- OWASP Password Storage Cheat Sheet: https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html
- NIST SP 800-63B-4: https://csrc.nist.gov/pubs/sp/800/63/b/4/final
- ISO/IEC 27701:2025, resumen de cambios: https://www.dnv.com/assurance/Management-Systems/new-iso/transition/revision-of-iso-iec-27701/
- Calendario de soporte de Node.js (web y herramientas): https://endoflife.date/nodejs
- Calendario de soporte de Python (API): https://devguide.python.org/versions/
- Política de versiones de PostgreSQL: https://www.postgresql.org/support/versioning/
- Anuncio de PostgreSQL 19: https://www.postgresql.org/about/news/postgresql-19-released-3449/
- SIC, foro sobre la reforma de la Ley 1581: https://sedeelectronica.sic.gov.co/noticias/la-sic-lidera-discusion-sobre-la-reforma-la-ley-de-proteccion-de-datos-personales-en-colombia
- Proyecto de Ley Estatutaria 282 de 2026 Cámara: https://vlex.com.co/vid/proyecto-ley-estatutaria-numero-1134555141
- RFC 9457 (detalles de problemas en API HTTP): https://www.rfc-editor.org/rfc/rfc9457
- WCAG 2.2: https://www.w3.org/TR/WCAG22/
