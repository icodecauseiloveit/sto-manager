import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance } from 'fastify';

/**
 * Límite general de solicitudes (docs/PLANIFICACION.md §7.7).
 *
 * Hasta F1 no hay sesiones, así que se cuenta por IP con un tope alto: muchos usuarios de una
 * misma planta pueden salir a internet por una sola IP corporativa. En F1 la clave pasa a ser la
 * sesión (300 por minuto) y el inicio de sesión tendrá además límites propios por cuenta.
 * La respuesta 429 la arma el manejador de problemas (RFC 9457) e incluye Retry-After.
 */
export interface RateLimitSettings {
  max: number;
  timeWindowMs: number;
}

export const DEFAULT_RATE_LIMIT: RateLimitSettings = { max: 1_000, timeWindowMs: 60_000 };

export async function installRateLimit(
  app: FastifyInstance,
  settings: RateLimitSettings = DEFAULT_RATE_LIMIT,
): Promise<void> {
  await app.register(rateLimit, {
    global: true,
    max: settings.max,
    timeWindow: settings.timeWindowMs,
    // Con trustProxy limitado a 127.0.0.1, request.ip es la IP real que informa el proxy local.
    keyGenerator: (request) => request.ip,
  });
}
