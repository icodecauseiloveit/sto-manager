import { existsSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/**
 * En producción la API entrega la aplicación web compilada desde el mismo origen.
 * En desarrollo la sirve Vite, así que esta función no registra nada.
 *
 * Devuelve la función que el manejador de "no encontrado" usa para responder con
 * index.html en las rutas del cliente (por ejemplo /paradas/123).
 */
export type WebAppFallback = (request: FastifyRequest, reply: FastifyReply) => boolean;

const noWebApp: WebAppFallback = () => false;

export async function installWebApp(
  app: FastifyInstance,
  root: string | undefined,
): Promise<WebAppFallback> {
  if (root === undefined) return noWebApp;
  // La ruta viene de la configuración del operador, nunca de una solicitud.
  // eslint-disable-next-line security/detect-non-literal-fs-filename
  if (!existsSync(join(root, 'index.html'))) {
    app.log.warn({ root }, 'No se encontró la aplicación web compilada; solo se sirve la API');
    return noWebApp;
  }

  await app.register(fastifyStatic, {
    root,
    prefix: '/',
    wildcard: false,
    index: false,
    serveDotFiles: false,
    setHeaders(reply, filePath) {
      // Los archivos de /assets llevan hash en el nombre: se pueden guardar un año.
      void reply.header(
        'Cache-Control',
        relative(root, filePath).startsWith(`assets${sep}`)
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
      );
    },
  });

  return (request, reply) => {
    const path = request.url.split('?')[0] ?? '';
    const isReadOnly = request.method === 'GET' || request.method === 'HEAD';
    const looksLikeFile = /\.[a-z0-9]+$/i.test(path);
    if (!isReadOnly || path === '/api' || path.startsWith('/api/') || looksLikeFile) return false;
    void reply.header('Cache-Control', 'no-cache').sendFile('index.html');
    return true;
  };
}
