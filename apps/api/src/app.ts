import { randomUUID } from 'node:crypto';
import Fastify, { type FastifyInstance } from 'fastify';
import type { AppConfig } from './config.ts';
import { installAuthorization, type AuthResolver } from './http/authorization.ts';
import { installProblemHandling } from './http/problems.ts';
import { installRateLimit, type RateLimitSettings } from './http/rate-limit.ts';
import { installSecurityHeaders } from './http/security-headers.ts';
import { installWebApp } from './http/web-app.ts';
import { registerHealthRoutes } from './routes/health.ts';

export interface AppDependencies {
  config: Pick<AppConfig, 'logLevel' | 'webDistDir'>;
  isDatabaseReachable: () => Promise<boolean>;
  /** Hasta F1 nadie tiene sesión; las pruebas inyectan un resolvedor propio. */
  resolveAuth?: AuthResolver;
  /** Las pruebas usan un límite bajo para verificar la respuesta 429. */
  rateLimit?: RateLimitSettings;
}

const ONE_MEBIBYTE = 1_048_576;

export async function buildApp(deps: AppDependencies): Promise<FastifyInstance> {
  const app = Fastify({
    logger:
      deps.config.logLevel === 'silent'
        ? false
        : {
            level: deps.config.logLevel,
            redact: {
              paths: [
                'req.headers.authorization',
                'req.headers.cookie',
                'req.headers["x-sto-csrf"]',
                'res.headers["set-cookie"]',
                '*.password',
                '*.token',
                '*.secret',
                '*.apiKey',
              ],
              censor: '[REDACTADO]',
            },
          },
    // Solo se confía en el proxy local (Vite en desarrollo, Caddy en producción).
    trustProxy: '127.0.0.1',
    bodyLimit: ONE_MEBIBYTE,
    requestTimeout: 30_000,
    return503OnClosing: true,
    requestIdHeader: false,
    genReqId: () => randomUUID(),
  });

  // El orden importa: las reglas deben existir antes de registrar cualquier ruta.
  await installSecurityHeaders(app);
  // El límite se evalúa antes de resolver la sesión, que es la parte costosa de cada solicitud.
  await installRateLimit(app, deps.rateLimit);
  installAuthorization(app, deps.resolveAuth);
  const serveWebApp = await installWebApp(app, deps.config.webDistDir);
  installProblemHandling(app, { serveWebApp });

  registerHealthRoutes(app, { isDatabaseReachable: deps.isDatabaseReachable });

  return app;
}
