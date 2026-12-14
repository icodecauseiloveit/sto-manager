import { describe, expect, it, vi } from 'vitest';
import { createPool } from './pool.ts';

const config = {
  host: '127.0.0.1',
  port: 5432,
  database: 'sto_manager',
  user: 'sto_app',
  password: 'no-se-usa-en-esta-prueba',
  ssl: false,
  applicationName: 'prueba',
  maxConnections: 1,
};

describe('createPool', () => {
  it('atiende la caída de una conexión inactiva sin tumbar el proceso', async () => {
    const onIdleClientError = vi.fn();
    const pool = createPool(config, { onIdleClientError });
    const error = new Error('terminating connection due to administrator command');

    expect(() => pool.emit('error', error)).not.toThrow();
    expect(onIdleClientError).toHaveBeenCalledWith(error);
    await pool.end();
  });
});
