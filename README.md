# STO Manager

Plataforma SaaS para planear, ejecutar y cerrar proyectos de mantenimiento mayor (paradas de
planta: *shutdown, turnaround, outage*): alcance, fases, hitos, programación, avance, riesgos,
compromisos y evidencias, con trazabilidad completa.

**Estado:** fase F0 (fundaciones). El plan completo está en
[docs/PLANIFICACION.md](docs/PLANIFICACION.md).

## Regla cero

> Ningún secreto llega a GitHub. Nunca.

`.env`, llaves, certificados, volcados y respaldos están excluidos por `.gitignore`; gitleaks
revisa cada commit en su equipo y todo el historial en la CI. Si un secreto se filtra, siga el
§10.7 del plan: **primero se revoca y se rota**, después se limpia.

## Requisitos

| Herramienta | Versión | Para qué |
|---|---|---|
| Node.js | 26 LTS (ver `.node-version`) | Web y herramientas |
| pnpm | 12 (fijado en `packageManager`) | Dependencias de la web y scripts |
| uv | 0.11 o superior | Instala Python 3.14 y las dependencias de la API |
| Docker con Compose | reciente | PostgreSQL, Mailpit y ClamAV locales |
| mkcert | 1.4.4 | Certificado HTTPS local |
| gitleaks | 8.30.1 | Bloquear secretos antes de cada commit |

En **Windows**, trabaje dentro de **WSL2 con Ubuntu** para tener paridad con el servidor Linux.

### Instalar las herramientas

- **Node.js 26:** con [fnm](https://github.com/Schniz/fnm) (lee `.node-version`) o el instalador
  oficial de nodejs.org.
- **pnpm:** `npm install -g pnpm@12`. Dentro del proyecto, pnpm usa sola la versión fijada.
- **uv:** `curl -LsSf https://astral.sh/uv/install.sh | sh` o `pipx install uv`. No necesita instalar
  Python antes: `pnpm setup:api` hace que uv descargue la versión de `.python-version`.
- **gitleaks:** descargue el binario de
  [sus versiones en GitHub](https://github.com/gitleaks/gitleaks/releases/tag/v8.30.1) y verifique
  la suma con el archivo `checksums.txt` de la misma versión; o, si tiene Go,
  `go install github.com/zricethezav/gitleaks/v8@v8.30.1`. Sin gitleaks, los commits se bloquean
  a propósito.
- **mkcert en WSL2:** el navegador corre en Windows, así que la autoridad local debe ser la de
  Windows.
  1. En PowerShell: `winget install FiloSottile.mkcert` y luego `mkcert -install`.
  2. En PowerShell: `mkcert -CAROOT` y anote la ruta.
  3. En WSL instale mkcert (`sudo apt install mkcert libnss3-tools`) y ejecute
     `export CAROOT=/mnt/c/Users/<usuario>/AppData/Local/mkcert` (la ruta del paso 2).
  4. `pnpm certs`.

## Primeros pasos

```sh
pnpm install          # dependencias de la web y ganchos de git
pnpm setup:api       # dependencias de la API (uv instala Python 3.14 si falta)
pnpm setup:env        # crea .env con secretos aleatorios (permisos 600)
pnpm certs            # certificado para https://sto.localhost:5443
pnpm db:up            # PostgreSQL 19 y Mailpit, solo en 127.0.0.1
pnpm dev              # API y web
```

Abra **https://sto.localhost:5443**. La pantalla de F0 confirma que la API y la base de datos
responden. Si desde Windows no carga, active `networkingMode=mirrored` en `.wslconfig`.

## Comandos

| Comando | Qué hace |
|---|---|
| `pnpm dev` | API (http://127.0.0.1:3000, solo local) y web con HTTPS |
| `pnpm check` | Lint, formato, tipos y pruebas de web y API: lo mismo que la CI |
| `pnpm test` | Pruebas de todos los paquetes |
| `pnpm build` | Compila la web |
| `pnpm start` | Ejecuta la API |
| `pnpm db:up` / `pnpm db:down` | Levanta o detiene los servicios locales |
| `pnpm format` | Aplica el formato (prettier y ruff) |

## Estructura

```
apps/api        API Python (FastAPI): autorización por defecto, cabeceras, errores, salud
apps/web        Aplicación web React + Vite
packages/shared Copia del catálogo de permisos para la web (la fuente está en la API)
packages/ui     Tokens del sistema de diseño y prueba de contraste
infra/db        Roles de PostgreSQL con mínimo privilegio y su verificación
infra/local     Docker Compose para desarrollo
docs/           Plan, ADR, modelo de amenazas, glosario
```

## Documentación

- [Plan maestro](docs/PLANIFICACION.md)
- [Decisiones de arquitectura](docs/adr/README.md)
- [Modelo de amenazas](docs/seguridad/modelo-amenazas.md)
- [Glosario](docs/glosario.md)
- [Política de seguridad](SECURITY.md)
