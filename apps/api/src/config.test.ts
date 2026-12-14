import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { ConfigError, loadConfig } from './config.ts';

const key = () => randomBytes(32).toString('base64');

function validEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
  return {
    NODE_ENV: 'development',
    APP_ORIGIN: 'https://sto.localhost:5443',
    DB_HOST: '127.0.0.1',
    DB_NAME: 'sto_manager',
    DB_APP_PASSWORD: 'una-contrasena-larga-y-aleatoria',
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
    const problems = problemsOf(validEnv({ DB_APP_PASSWORD: 'CAMBIAR', HMAC_KEY: 'CAMBIAR' }));
    expect(problems).toContain('DB_APP_PASSWORD: tiene el valor de ejemplo CAMBIAR');
    expect(problems).toContain('HMAC_KEY: tiene el valor de ejemplo CAMBIAR');
  });

  it('nunca incluye el valor de un secreto en el mensaje de error', () => {
    const secret = 'corta';
    try {
      loadConfig(validEnv({ DB_APP_PASSWORD: secret }));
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
