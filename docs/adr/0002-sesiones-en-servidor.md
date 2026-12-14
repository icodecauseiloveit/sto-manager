# ADR-002: Sesiones en servidor con cookie `__Host-`, no JWT

- Estado: Aceptada
- Fecha: 2026-12-14

## Contexto

Los usuarios trabajan por turnos y se retiran o cambian de rol con frecuencia (contratistas).
Una sesión comprometida debe poder cortarse al instante.

## Decisión

- La sesión vive en PostgreSQL; la cookie `__Host-sto_sid` (`Secure`, `HttpOnly`,
  `SameSite=Lax`, `Path=/`) solo lleva un identificador aleatorio de 256 bits.
- En la base se guarda el SHA-256 del identificador, nunca el identificador.
- Peticiones que cambian datos: token anti-CSRF en la cabecera `X-STO-CSRF` y verificación de
  `Origin`.
- Se implementa en F1 (§6.2 del plan).

## Consecuencias

- Revocación inmediata por usuario, por dispositivo o por cambio de permisos.
- Una consulta a la base por petición para validar la sesión; aceptable para el volumen previsto.
- JavaScript del navegador nunca toca la credencial.

## Alternativas descartadas

- JWT en `localStorage`: robable por XSS y sin revocación real.
- JWT en cookie: la revocación exige una lista de bloqueo que termina siendo una sesión en
  servidor con más piezas criptográficas que mantener.
