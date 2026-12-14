import type { FastifyInstance, FastifyRequest } from 'fastify';
import { isPermission, type Permission } from '@sto/shared';
import { forbidden, unauthorized } from './problems.ts';

/**
 * Negación por defecto (docs/PLANIFICACION.md §6.6 y §6.8).
 *
 * 1. Toda ruta bajo /api DEBE declarar un permiso del catálogo o marcarse pública.
 *    Si no lo hace, la aplicación no arranca: es imposible olvidar proteger un endpoint.
 * 2. Fuera de /api solo existen rutas de lectura (GET/HEAD) para los archivos de la web.
 * 3. En cada solicitud: sin sesión → 401; sin el permiso de la función → 403.
 *    La autorización sobre el objeto concreto (404 si es ajeno) la hace cada módulo con RLS.
 */

export interface AuthContext {
  userId: string;
  organizationId: string;
  permissions: ReadonlySet<Permission>;
}

export type AuthResolver = (request: FastifyRequest) => Promise<AuthContext | null>;

declare module 'fastify' {
  interface FastifyContextConfig {
    /** Ruta accesible sin sesión. Debe ser la excepción y justificarse en el PR. */
    public?: boolean;
    /** Permiso del catálogo que exige la ruta. */
    permission?: Permission;
  }
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}

const READ_ONLY_METHODS = new Set(['GET', 'HEAD']);

function isApiPath(url: string): boolean {
  return url === '/api' || url.startsWith('/api/');
}

/** Hasta F1 no hay sesiones: nadie está autenticado. */
const noSessions: AuthResolver = async () => null;

export function installAuthorization(
  app: FastifyInstance,
  resolveAuth: AuthResolver = noSessions,
): void {
  app.decorateRequest('auth', null);

  app.addHook('onRoute', (route) => {
    const methods = Array.isArray(route.method) ? route.method : [route.method];
    const label = `${methods.join(',')} ${route.url}`;
    const config = route.config ?? {};

    if (!isApiPath(route.url)) {
      if (!methods.every((method) => READ_ONLY_METHODS.has(method))) {
        throw new Error(`Fuera de /api solo se permiten rutas de lectura: ${label}`);
      }
      return;
    }
    if (config.public === true) {
      if (config.permission !== undefined) {
        throw new Error(`Una ruta no puede ser pública y exigir permiso a la vez: ${label}`);
      }
      return;
    }
    if (!isPermission(config.permission)) {
      throw new Error(`Ruta sin permiso declarado (negación por defecto): ${label}`);
    }
  });

  app.addHook('onRequest', async (request) => {
    request.auth = await resolveAuth(request);
  });

  app.addHook('preHandler', async (request) => {
    const url = request.routeOptions.url;
    if (url === undefined || !isApiPath(url)) return;
    const { public: isPublic, permission } = request.routeOptions.config;
    if (isPublic === true) return;
    if (!request.auth) throw unauthorized();
    if (permission === undefined || !request.auth.permissions.has(permission)) throw forbidden();
  });
}
