# ADR-007: Código en inglés; interfaz y documentación en español

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Los usuarios hablan español de Colombia. El ecosistema (librerías, mensajes de error, ejemplos)
está en inglés. Mezclar idiomas en identificadores produce nombres inconsistentes.

## Decisión

- Identificadores de código, tablas y columnas en inglés (`turnaround`, `milestone`,
  `work_front`).
- Textos de interfaz, mensajes de error al usuario, comentarios explicativos y documentación en
  español, con tratamiento de "usted".
- `docs/glosario.md` mantiene la correspondencia entre términos de dominio y nombres en código.

## Consecuencias

- Una persona que lea el código sin conocer el dominio necesita el glosario.
- Los textos de interfaz se pueden externalizar para otros idiomas sin tocar identificadores.
