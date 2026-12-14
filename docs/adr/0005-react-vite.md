# ADR-005: React con Vite para la web

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

La interfaz es densa (Gantt de miles de actividades, tablas virtualizadas, Riel H) y debe
funcionar con una CSP estricta sin scripts en línea.

## Decisión

- React con Vite. En desarrollo Vite sirve la web con HTTPS (certificados de mkcert) y reenvía
  `/api` a la API local; en producción la API entrega la web compilada desde el mismo origen.
- `assetsInlineLimit: 0`: ningún recurso se incrusta como `data:`, de modo que la CSP solo
  necesita `'self'`.
- Desde F2: TanStack Router (guardas y carga diferida por rol), TanStack Query y TanStack Table.

## Consecuencias

- La compilación de producción no contiene scripts en línea (verificado en F0).
- La web nunca decide permisos: solo oculta lo que la API ya negaría.

## Alternativas descartadas

- SvelteKit: viable, pero el ecosistema de tablas virtualizadas y componentes accesibles de
  React es más amplio para este tipo de interfaz.
