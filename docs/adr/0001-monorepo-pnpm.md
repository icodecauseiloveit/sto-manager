# ADR-001: Monorepo con pnpm workspaces y política de cadena de suministro

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

La API y la web comparten tipos, esquemas de validación y el catálogo de permisos. Un solo
desarrollador mantiene todo. Los ataques a la cadena de suministro de npm (paquetes legítimos
comprometidos y retirados en pocas horas) son el riesgo A03 de OWASP Top 10:2025.

## Decisión

- Un solo repositorio con `apps/*` y `packages/*`, gestionado con pnpm 12 (versión fijada en
  `packageManager`).
- `pnpm-workspace.yaml` aplica la política del plan (§11.4): `minimumReleaseAge` de 7 días,
  `trustPolicy: no-downgrade`, `blockExoticSubdeps`, `engineStrict` y scripts de instalación
  bloqueados salvo los aprobados explícitamente en `allowBuilds`.
- La CI instala con `--frozen-lockfile`.

## Consecuencias

- Un cambio en el catálogo de permisos rompe la compilación de la API y la web a la vez: bueno.
- Una versión recién publicada no se puede adoptar durante 7 días, ni siquiera un parche de
  seguridad. Si urge, se exceptúa con `minimumReleaseAgeExclude` y se documenta en el PR.

## Alternativas descartadas

- Repositorios separados: duplicaría tipos y permisos, y su sincronización sería manual.
- npm workspaces: sin las políticas de edad mínima, confianza y bloqueo de scripts de pnpm.
