# ADR-009: TypeScript ejecutado directamente por Node en la API; TypeScript 6

- Estado: Aceptada para la web y las herramientas; **reemplazada en la API por la [ADR-011](0011-backend-en-python.md)**
- Fecha: 2026-12-14

## Contexto

Node.js ejecuta TypeScript eliminando las anotaciones de tipo, sin compilador. Cada herramienta
de compilación adicional es una dependencia más que mantener (regla R9).

Además, TypeScript 7 (compilador nativo) ya existe, pero typescript-eslint aún exige
TypeScript inferior a 6.1.

## Decisión

- La API y los paquetes se ejecutan con `node src/server.ts`, sin paso de compilación.
  `tsc --noEmit` solo verifica tipos.
- `tsconfig.base.json` activa `erasableSyntaxOnly`, `verbatimModuleSyntax` y
  `allowImportingTsExtensions`: solo se permite sintaxis que Node puede eliminar (sin `enum`,
  sin propiedades en parámetros del constructor, sin `namespace`).
- TypeScript 6.0 hasta que typescript-eslint soporte la versión 7.

## Consecuencias

- Menos dependencias y el mismo archivo en desarrollo y producción.
- Los errores de tipo no impiden ejecutar; los detiene `pnpm typecheck` en el gancho y en la CI.

## Alternativas descartadas

- tsx o esbuild para la API: dependencias adicionales sin beneficio en este caso.
