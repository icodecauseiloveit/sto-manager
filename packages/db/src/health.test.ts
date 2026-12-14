import { describe, expect, it } from 'vitest';
import { isDatabaseReachable } from './health.ts';

describe('isDatabaseReachable', () => {
  it('responde true cuando la consulta funciona', async () => {
    await expect(isDatabaseReachable({ query: async () => ({ rows: [] }) })).resolves.toBe(true);
  });

  it('responde false sin propagar el error cuando la base no responde', async () => {
    const failing = {
      query: async () => {
        throw new Error('connect ECONNREFUSED 127.0.0.1:5432');
      },
    };
    await expect(isDatabaseReachable(failing)).resolves.toBe(false);
  });
});
