# ADR-004: Fastify como servidor de la API

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

La regla R1 del plan exige que ninguna ruta pueda existir sin permiso declarado. Se necesita un
servidor que permita imponerlo en el momento de registrar cada ruta, no solo en cada petición.

## Decisión

Fastify 5. El hook `onRoute` rechaza al arrancar toda ruta de `/api` sin permiso del catálogo y
toda ruta de escritura fuera de `/api` (`apps/api/src/http/authorization.ts`). Se usan sus
complementos oficiales `@fastify/helmet` y `@fastify/static`.

## Consecuencias

- Olvidar proteger un endpoint impide que la API arranque y rompe las pruebas.
- Validación por esquema y límites de tamaño integrados.

## Alternativas descartadas

- Express: sin un mecanismo equivalente al registrar rutas; habría que construirlo.
- NestJS: más estructura y dependencias de las que necesita una sola persona.
