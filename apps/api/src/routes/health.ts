import type { FastifyInstance } from 'fastify';

export interface HealthDependencies {
  isDatabaseReachable: () => Promise<boolean>;
}

/** Estado del servicio para el monitoreo. Pública a propósito: no revela datos ni versiones. */
export function registerHealthRoutes(app: FastifyInstance, deps: HealthDependencies): void {
  app.get('/api/health', { config: { public: true } }, async (_request, reply) => {
    const databaseUp = await deps.isDatabaseReachable();
    return reply.status(databaseUp ? 200 : 503).send({
      status: databaseUp ? 'ok' : 'degradado',
      checks: { database: databaseUp ? 'up' : 'down' },
    });
  });
}
