# ADR-008: Sistema de diseño propio, sin kits de componentes

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

El plan (§14) pide una identidad visual propia, inspirada en salas de control (ANSI/ISA-101) y
planos P&ID, que no se parezca a las interfaces genéricas.

## Decisión

- Tokens en `packages/ui/src/tokens.css` (dos temas: Turno noche y Campo) y CSS Modules.
- Fuentes Saira y Atkinson Hyperlegible Next, alojadas en el propio servidor (paquetes
  `@fontsource-variable`, licencia OFL). Ambas incluyen cifras tabulares (`tnum`), verificado
  en F0.
- `contrast.test.ts` verifica WCAG 2.2 AA para todo color de texto sobre toda superficie.

## Consecuencias

- Más trabajo inicial en componentes base (F2).
- Un cambio de color que baje el contraste rompe las pruebas.

## Alternativas descartadas

- Kits de componentes populares: apariencia reconocible y estilos difíciles de despegar.
