import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.ts';

const key = () => randomBytes(32).toString('base64');
const PLACEHOLDER = 'CAMBIAR';

function validEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'development',
    APP_ORIGIN: 'https://sto.localhost:5443',
    DB_HOST: '127.0.0.1',
    DB_NAME: 'sto_manager',
    DB_APP_PASSWORD: randomBytes(24).toString('base64url'),
    HMAC_KEY: key(),
    FIELD_ENCRYPTION_KEK: key(),
    ...overrides,
  };
}

function problemsOf(env: NodeJS.ProcessEnv): readonly string[] {
  try {
    loadConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.problems;
    throw error;
  }
  return [];
}

describe('loadConfig', () => {
  it('acepta una configuración completa y aplica valores por defecto seguros', () => {
    const config = loadConfig(validEnv());
    expect(config.api).toEqual({ host: '127.0.0.1', port: 3000 });
    expect(config.db.user).toBe('sto_app');
    expect(config.db.ssl).toBe(false);
    expect(config.secrets.hmacKey).toHaveLength(32);
  });

  it('se niega a arrancar con los valores de ejemplo CAMBIAR', () => {
    const keys = ['DB_APP_PASSWORD', 'HMAC_KEY'];
    const problems = problemsOf(validEnv(Object.fromEntries(keys.map((k) => [k, PLACEHOLDER]))));
    for (const k of keys) {
      expect(problems).toContain(`${k}: tiene el valor de ejemplo ${PLACEHOLDER}`);
    }
  });

  it('nunca incluye el valor de un secreto en el mensaje de error', () => {
    const secret = randomBytes(4).toString('hex'); // 8 caracteres: menos del mínimo
    try {
      loadConfig(validEnv({ ['DB_APP_PASSWORD']: secret }));
      expect.unreachable('debía fallar');
    } catch (error) {
      expect(error).toBeInstanceOf(ConfigError);
      expect((error as Error).message).toContain('DB_APP_PASSWORD');
      expect((error as Error).message).not.toContain(secret);
    }
  });

  it('exige claves de al menos 32 bytes', () => {
    const problems = problemsOf(validEnv({ HMAC_KEY: randomBytes(16).toString('base64') }));
    expect(problems.some((p) => p.startsWith('HMAC_KEY:'))).toBe(true);
  });

  it('exige que las dos claves sean distintas', () => {
    const shared = key();
    const problems = problemsOf(validEnv({ HMAC_KEY: shared, FIELD_ENCRYPTION_KEK: shared }));
    expect(problems).toContain('HMAC_KEY y FIELD_ENCRYPTION_KEK: deben ser claves distintas');
  });

  it('exige HTTPS en producción', () => {
    const problems = problemsOf(
      validEnv({ NODE_ENV: 'production', APP_ORIGIN: 'http://sto.example.com' }),
    );
    expect(problems).toContain('APP_ORIGIN: en producción debe usar https://');
  });

  it('informa las variables que faltan', () => {
    const problems = problemsOf(validEnv({ DB_HOST: undefined }));
    expect(problems.some((p) => p.startsWith('DB_HOST:'))).toBe(true);
  });
});
