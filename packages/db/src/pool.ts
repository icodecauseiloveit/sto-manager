import pg from 'pg';

export interface DatabaseConfig {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  /** TLS obligatorio cuando la base de datos está en otro equipo (§8.3). */
  ssl: boolean;
  applicationName: string;
  maxConnections: number;
}

/** Tiempos máximos del rol de aplicación (§7.7); el rol en PostgreSQL tiene los mismos topes. */
const STATEMENT_TIMEOUT_MS = 5_000;
const IDLE_IN_TRANSACTION_TIMEOUT_MS = 10_000;
const CONNECTION_TIMEOUT_MS = 3_000;

export interface PoolHooks {
  /**
   * Obligatorio: PostgreSQL puede cerrar conexiones inactivas (reinicio, mantenimiento).
   * Sin este manejador, el evento "error" del pool tumbaría el proceso; con él, el pool
   * descarta la conexión y la siguiente consulta abre otra.
   */
  onIdleClientError: (error: Error) => void;
}

export function createPool(config: DatabaseConfig, hooks: PoolHooks): pg.Pool {
  const pool = new pg.Pool({
    host: config.host,
    port: config.port,
    database: config.database,
    user: config.user,
    password: config.password,
    ssl: config.ssl ? { rejectUnauthorized: true } : false,
    application_name: config.applicationName,
    statement_timeout: STATEMENT_TIMEOUT_MS,
    idle_in_transaction_session_timeout: IDLE_IN_TRANSACTION_TIMEOUT_MS,
    connectionTimeoutMillis: CONNECTION_TIMEOUT_MS,
    max: config.maxConnections,
  });
  pool.on('error', hooks.onIdleClientError);
  return pool;
}
