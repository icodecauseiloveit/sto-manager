import type { FastifyInstance } from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import type { Permission } from '@sto/shared';
import { buildApp } from '../app.ts';
import type { AuthContext } from './authorization.ts';

let app: FastifyInstance | undefined;

afterEach(async () => {
  await app?.close();
  app = undefined;
});

function user(permissions: Permission[]): AuthContext {
  return { userId: 'u-1', organizationId: 'org-1', permissions: new Set(permissions) };
}

async function appWith(auth: AuthContext | null = null): Promise<FastifyInstance> {
  app = await buildApp({
    config: { logLevel: 'silent', webDistDir: undefined },
    isDatabaseReachable: async () => true,
    resolveAuth: async () => auth,
  });
  return app;
}

/** Registra una ruta y espera a que Fastify la procese: el error puede llegar en cualquiera de los dos pasos. */
async function register(instance: FastifyInstance, define: () => void): Promise<void> {
  define();
  await instance.ready();
}

describe('negación por defecto al registrar rutas', () => {
  it('impide arrancar si una ruta de /api no declara permiso', async () => {
    const instance = await appWith();
    await expect(
      register(instance, () => instance.get('/api/actividades', async () => [])),
    ).rejects.toThrow(/sin permiso declarado/);
  });

  it('impide declarar un permiso que no está en el catálogo', async () => {
    const instance = await appWith();
    await expect(
      register(instance, () =>
        instance.get(
          '/api/actividades',
          { config: { permission: 'actividad.todo' as Permission } },
          async () => [],
        ),
      ),
    ).rejects.toThrow(/sin permiso declarado/);
  });

  it('impide que una ruta sea pública y exija permiso a la vez', async () => {
    const instance = await appWith();
    await expect(
      register(instance, () =>
        instance.get(
          '/api/mixta',
          { config: { public: true, permission: 'activity.view' } },
          async () => [],
        ),
      ),
    ).rejects.toThrow(/pública y exigir permiso/);
  });

  it('impide rutas de escritura fuera de /api', async () => {
    const instance = await appWith();
    await expect(
      register(instance, () => instance.post('/guardar', async () => ({}))),
    ).rejects.toThrow(/solo se permiten rutas de lectura/);
  });
});

describe('control de acceso en cada solicitud', () => {
  async function appWithProtectedRoute(auth: AuthContext | null): Promise<FastifyInstance> {
    const instance = await appWith(auth);
    await register(instance, () =>
      instance.patch(
        '/api/actividades/:id',
        { config: { permission: 'activity.edit' } },
        async () => ({ ok: true }),
      ),
    );
    return instance;
  }

  it('responde 401 sin sesión', async () => {
    const instance = await appWithProtectedRoute(null);
    const response = await instance.inject({ method: 'PATCH', url: '/api/actividades/1' });
    expect(response.statusCode).toBe(401);
    expect(response.headers['content-type']).toContain('application/problem+json');
  });

  it('responde 403 si la sesión no tiene el permiso de la función', async () => {
    const instance = await appWithProtectedRoute(user(['activity.view']));
    const response = await instance.inject({ method: 'PATCH', url: '/api/actividades/1' });
    expect(response.statusCode).toBe(403);
  });

  it('deja pasar cuando la sesión tiene el permiso', async () => {
    const instance = await appWithProtectedRoute(user(['activity.edit']));
    const response = await instance.inject({ method: 'PATCH', url: '/api/actividades/1' });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ok: true });
  });
});
