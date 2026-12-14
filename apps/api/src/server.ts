import { fileURLToPath } from 'node:url';
import { createPool, isDatabaseReachable } from '@sto/db';
import { buildApp } from './app.ts';
import { ConfigError, loadConfig, type AppConfig } from './config.ts';

/**
 * Punto de entrada. Falla cerrado (docs/PLANIFICACION.md §7.8): configuración inválida,
 * promesas rechazadas sin manejar o excepciones no controladas terminan el proceso;
 * systemd (o el desarrollador) lo vuelve a iniciar en un estado conocido.
 */

function readConfig(): AppConfig {
  try {
    return loadConfig(process.env);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

const config = readConfig();

// Hasta que exista el registro de la API, los avisos del pool van a la salida de error.
let logIdleClientError = (error: Error): void => {
  console.error('Conexión inactiva con PostgreSQL perdida:', error.message);
};
const pool = createPool(config.db, { onIdleClientError: (error) => logIdleClientError(error) });

const defaultWebDist = fileURLToPath(new URL('../../web/dist/', import.meta.url));
const app = await buildApp({
  config: {
    logLevel: config.logLevel,
    webDistDir: config.webDistDir ?? (config.env === 'production' ? defaultWebDist : undefined),
  },
  isDatabaseReachable: () => isDatabaseReachable(pool),
});

logIdleClientError = (error) => {
  app.log.warn({ err: error }, 'Conexión inactiva con PostgreSQL perdida; el pool la descarta');
};

process.on('unhandledRejection', (reason) => {
  app.log.fatal({ err: reason }, 'Promesa rechazada sin manejar; el proceso termina');
  process.exit(1);
});
process.on('uncaughtException', (error) => {
  app.log.fatal({ err: error }, 'Excepción no controlada; el proceso termina');
  process.exit(1);
});

let shuttingDown = false;
async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info({ signal }, 'Apagado ordenado: se terminan las solicitudes en curso');
  await app.close();
  await pool.end();
  process.exit(0);
}
process.once('SIGTERM', (signal) => void shutdown(signal));
process.once('SIGINT', (signal) => void shutdown(signal));

await app.listen({ host: config.api.host, port: config.api.port });
