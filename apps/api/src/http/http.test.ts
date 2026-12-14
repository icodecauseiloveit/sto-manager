import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyInstance } from 'fastify';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { buildApp } from '../app.ts';
import { HttpProblem } from './problems.ts';

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

async function appWith(
  options: { databaseUp?: boolean; webDistDir?: string } = {},
): Promise<FastifyInstance> {
  app = await buildApp({
    config: { logLevel: 'silent', webDistDir: options.webDistDir },
    isDatabaseReachable: async () => options.databaseUp ?? true,
  });
  return app;
}

describe('cabeceras de seguridad', () => {
  it('se envían en las respuestas de la API', async () => {
    const response = await (await appWith()).inject({ method: 'GET', url: '/api/health' });
    const h = response.headers;
    expect(h['content-security-policy']).toContain("default-src 'none'");
    expect(h['content-security-policy']).toContain("script-src 'self'");
    expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(h['strict-transport-security']).toBe('max-age=63072000; includeSubDomains');
    expect(h['x-content-type-options']).toBe('nosniff');
    expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin');
    expect(h['cross-origin-opener-policy']).toBe('same-origin');
    expect(h['cross-origin-resource-policy']).toBe('same-origin');
    expect(h['permissions-policy']).toBe('camera=(), microphone=(), geolocation=(), payment=()');
    expect(h['cache-control']).toBe('no-store');
    expect(h['x-powered-by']).toBeUndefined();
  });
});

describe('salud', () => {
  it('responde 200 cuando la base de datos responde', async () => {
    const response = await (await appWith()).inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', checks: { database: 'up' } });
  });

  it('responde 503 cuando la base de datos no responde', async () => {
    const instance = await appWith({ databaseUp: false });
    const response = await instance.inject({ method: 'GET', url: '/api/health' });
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ status: 'degradado', checks: { database: 'down' } });
  });
});

describe('errores (RFC 9457)', () => {
  it('una ruta desconocida de la API responde 404 como problema', async () => {
    const response = await (await appWith()).inject({ method: 'GET', url: '/api/no-existe' });
    expect(response.statusCode).toBe(404);
    expect(response.headers['content-type']).toContain('application/problem+json');
    const body = response.json<{ type: string; status: number; requestId: string }>();
    expect(body).toMatchObject({ type: 'about:blank', status: 404 });
    expect(body.requestId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('un error interno no expone mensaje ni traza', async () => {
    const instance = await appWith();
    instance.get('/api/falla', { config: { public: true } }, async () => {
      throw new Error('detalle interno: tabla users en 10.0.0.5');
    });
    const response = await instance.inject({ method: 'GET', url: '/api/falla' });
    expect(response.statusCode).toBe(500);
    expect(response.body).not.toContain('detalle interno');
    expect(response.body).not.toContain('10.0.0.5');
    expect(response.body).not.toContain('at ');
  });

  it('un JSON mal formado responde 400 sin repetir la entrada', async () => {
    const instance = await appWith();
    instance.post('/api/eco', { config: { public: true } }, async () => ({ recibido: true }));
    const response = await instance.inject({
      method: 'POST',
      url: '/api/eco',
      headers: { 'content-type': 'application/json' },
      payload: '{"<script>": ',
    });
    expect(response.statusCode).toBe(400);
    expect(response.body).not.toContain('<script>');
  });

  it('un cuerpo de más de 1 MiB se rechaza con 413', async () => {
    const instance = await appWith();
    instance.post('/api/eco', { config: { public: true } }, async () => ({ recibido: true }));
    const response = await instance.inject({
      method: 'POST',
      url: '/api/eco',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ relleno: 'x'.repeat(1_100_000) }),
    });
    expect(response.statusCode).toBe(413);
  });

  it('los problemas propios conservan su detalle', async () => {
    const instance = await appWith();
    instance.get('/api/conflicto', { config: { public: true } }, async () => {
      throw new HttpProblem(409, 'Luis cambió esta actividad hace 2 minutos.');
    });
    const response = await instance.inject({ method: 'GET', url: '/api/conflicto' });
    expect(response.statusCode).toBe(409);
    expect(response.json<{ detail: string }>().detail).toBe(
      'Luis cambió esta actividad hace 2 minutos.',
    );
  });
});

describe('límite de solicitudes', () => {
  it('responde 429 como problema, con Retry-After, al superar el límite', async () => {
    app = await buildApp({
      config: { logLevel: 'silent', webDistDir: undefined },
      isDatabaseReachable: async () => true,
      rateLimit: { max: 3, timeWindowMs: 60_000 },
    });
    for (let i = 0; i < 3; i += 1) {
      expect((await app.inject({ method: 'GET', url: '/api/health' })).statusCode).toBe(200);
    }
    const blocked = await app.inject({ method: 'GET', url: '/api/health' });
    expect(blocked.statusCode).toBe(429);
    expect(blocked.headers['content-type']).toContain('application/problem+json');
    expect(blocked.headers['retry-after']).toBeDefined();
  });
});

describe('aplicación web compilada', () => {
  let dist: string;

  beforeAll(() => {
    dist = mkdtempSync(join(tmpdir(), 'sto-web-'));
    mkdirSync(join(dist, 'assets'));
    writeFileSync(join(dist, 'index.html'), '<!doctype html><title>STO Manager</title>');
    writeFileSync(join(dist, 'assets', 'index-abc123.js'), 'console.log(1)');
  });

  afterAll(() => rmSync(dist, { recursive: true, force: true }));

  it('entrega index.html en las rutas del cliente, con CSP', async () => {
    const instance = await appWith({ webDistDir: dist });
    const response = await instance.inject({ method: 'GET', url: '/paradas/123' });
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain('STO Manager');
    expect(response.headers['content-security-policy']).toContain("script-src 'self'");
    expect(response.headers['cache-control']).toBe('no-cache');
  });

  it('guarda en caché por un año los archivos con hash', async () => {
    const instance = await appWith({ webDistDir: dist });
    const response = await instance.inject({ method: 'GET', url: '/assets/index-abc123.js' });
    expect(response.statusCode).toBe(200);
    expect(response.headers['cache-control']).toBe('public, max-age=31536000, immutable');
  });

  it('no devuelve index.html para un archivo inexistente ni para la API', async () => {
    const instance = await appWith({ webDistDir: dist });
    expect((await instance.inject({ method: 'GET', url: '/assets/falta.js' })).statusCode).toBe(
      404,
    );
    expect((await instance.inject({ method: 'GET', url: '/api/falta' })).statusCode).toBe(404);
  });
});
