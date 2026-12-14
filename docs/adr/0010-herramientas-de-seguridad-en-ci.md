# ADR-010: Herramientas de seguridad en la CI

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

El plan (§11.3) pide detección de secretos, análisis de dependencias, revisión de dependencias en
cada PR y análisis estático. El repositorio puede cambiar entre público y privado, y algunas
herramientas de GitHub solo son gratuitas en repositorios públicos.

## Decisión

- **gitleaks v8.30.1**, instalado con `go install`: la integridad del módulo se verifica contra
  el registro público sum.golang.org, sin depender de copiar a mano el hash de un binario.
  Antes de revisar el historial, un "canario" genera una clave falsa de STO Manager y exige que
  gitleaks la detecte; si la configuración se rompe, la CI falla en lugar de pasar en silencio.
- **pnpm audit** para vulnerabilidades conocidas, en lugar de OSV-Scanner: lee el lockfile de
  pnpm 12 de forma nativa.
- **CodeQL** y **revisión de dependencias** solo cuando el repositorio es público (gratuitos ahí).
  Si se vuelve privado, se evalúa Semgrep como reemplazo de CodeQL.
- Las acciones se fijan por SHA completo; `permissions: contents: read` por defecto.

## Consecuencias

- Las alertas de Dependabot y pnpm audit cubren dependencias en ambos casos de visibilidad.
- Un repositorio privado pierde CodeQL hasta que se configure la alternativa.
