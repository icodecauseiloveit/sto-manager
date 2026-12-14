import { z } from 'zod';
import type { DatabaseConfig } from '@sto/db';

/**
 * Configuración validada al arrancar (docs/PLANIFICACION.md §10.5).
 *
 * Si falta algo, tiene el valor de ejemplo CAMBIAR o es débil, la API no arranca.
 * Los mensajes de error nombran la variable y nunca muestran su valor.
 */

const PLACEHOLDER = 'CAMBIAR';
const MIN_KEY_BYTES = 32;

const base64Key = z
  .string()
  .refine(
    (value) =>
      /^[A-Za-z0-9+/]+={0,2}$/.test(value) && Buffer.from(value, 'base64').length >= MIN_KEY_BYTES,
    { message: `debe ser una clave de al menos ${MIN_KEY_BYTES} bytes en base64` },
  );

const port = z.coerce.number().int().min(1).max(65_535);

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  APP_ORIGIN: z.url({ protocol: /^https?$/ }),
  API_HOST: z.string().min(1).default('127.0.0.1'),
  API_PORT: port.default(3000),
  DB_HOST: z.string().min(1),
  DB_PORT: port.default(5432),
  DB_NAME: z.string().regex(/^[a-z_][a-z0-9_]{0,62}$/, 'nombre de base de datos no válido'),
  DB_APP_USER: z.string().min(1).default('sto_app'),
  DB_APP_PASSWORD: z.string().min(16, 'debe tener al menos 16 caracteres'),
  DB_SSL: z
    .enum(['true', 'false'])
    .default('false')
    .transform((value) => value === 'true'),
  HMAC_KEY: base64Key,
  FIELD_ENCRYPTION_KEK: base64Key,
  WEB_DIST_DIR: z.string().min(1).optional(),
});

type Env = z.infer<typeof EnvSchema>;

export interface AppConfig {
  env: Env['NODE_ENV'];
  logLevel: Env['LOG_LEVEL'];
  appOrigin: string;
  api: { host: string; port: number };
  db: DatabaseConfig;
  secrets: { hmacKey: Buffer; fieldEncryptionKek: Buffer };
  webDistDir: string | undefined;
}

export class ConfigError extends Error {
  readonly problems: readonly string[];

  constructor(problems: readonly string[]) {
    super(
      [
        'La configuración no es válida; la API no arranca.',
        ...problems.map((p) => `  - ${p}`),
        'Revise su archivo .env (puede crearlo con "pnpm setup:env").',
      ].join('\n'),
    );
    this.name = 'ConfigError';
    this.problems = problems;
  }
}

export function loadConfig(source: NodeJS.ProcessEnv): AppConfig {
  const problems: string[] = [];
  const keys = Object.keys(EnvSchema.shape) as (keyof Env)[];

  for (const key of keys) {
    if (source[key]?.includes(PLACEHOLDER)) {
      problems.push(`${key}: tiene el valor de ejemplo ${PLACEHOLDER}`);
    }
  }

  const parsed = EnvSchema.safeParse(source);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('.');
      if (!problems.some((p) => p.startsWith(`${key}:`))) {
        problems.push(
          `${key}: ${issue.code === 'invalid_type' ? 'falta o no es válida' : issue.message}`,
        );
      }
    }
  }

  if (problems.length > 0 || !parsed.success) {
    throw new ConfigError(problems);
  }

  const env = parsed.data;

  if (env.NODE_ENV === 'production' && !env.APP_ORIGIN.startsWith('https://')) {
    problems.push('APP_ORIGIN: en producción debe usar https://');
  }
  if (env.HMAC_KEY === env.FIELD_ENCRYPTION_KEK) {
    problems.push('HMAC_KEY y FIELD_ENCRYPTION_KEK: deben ser claves distintas');
  }
  if (problems.length > 0) {
    throw new ConfigError(problems);
  }

  return {
    env: env.NODE_ENV,
    logLevel: env.LOG_LEVEL,
    appOrigin: new URL(env.APP_ORIGIN).origin,
    api: { host: env.API_HOST, port: env.API_PORT },
    db: {
      host: env.DB_HOST,
      port: env.DB_PORT,
      database: env.DB_NAME,
      user: env.DB_APP_USER,
      password: env.DB_APP_PASSWORD,
      ssl: env.DB_SSL,
      applicationName: 'sto-manager-api',
      maxConnections: 10,
    },
    secrets: {
      hmacKey: Buffer.from(env.HMAC_KEY, 'base64'),
      fieldEncryptionKek: Buffer.from(env.FIELD_ENCRYPTION_KEK, 'base64'),
    },
    webDistDir: env.WEB_DIST_DIR,
  };
}
