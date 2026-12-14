import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

/**
 * Errores como "detalles de problema" (RFC 9457) sin trazas, rutas ni mensajes internos
 * (docs/PLANIFICACION.md §7.8). Cada respuesta lleva el identificador de la solicitud
 * para que el usuario pueda citarlo a soporte.
 */

const TITLES: Readonly<Record<number, string>> = {
  400: 'La solicitud no es válida.',
  401: 'Inicie sesión para continuar.',
  403: 'No tiene permiso para esta acción.',
  404: 'No encontramos lo que buscaba.',
  405: 'Este método no está permitido aquí.',
  409: 'Hay un cambio más reciente. Revise antes de guardar.',
  413: 'La solicitud es demasiado grande.',
  415: 'Tipo de contenido no admitido.',
  429: 'Demasiadas solicitudes. Espere un momento e intente de nuevo.',
  500: 'Ocurrió un error interno. Cite el identificador de la solicitud a soporte.',
  503: 'El servicio no está disponible en este momento.',
};

export class HttpProblem extends Error {
  readonly status: number;
  readonly detail: string | undefined;

  constructor(status: number, detail?: string) {
    super(TITLES[status] ?? TITLES[500]);
    this.name = 'HttpProblem';
    this.status = status;
    this.detail = detail;
  }
}

export const unauthorized = (): HttpProblem => new HttpProblem(401);
export const forbidden = (): HttpProblem => new HttpProblem(403);
export const notFound = (): HttpProblem => new HttpProblem(404);

export function sendProblem(
  request: FastifyRequest,
  reply: FastifyReply,
  status: number,
  detail?: string,
): FastifyReply {
  return reply
    .status(status)
    .type('application/problem+json')
    .header('Cache-Control', 'no-store')
    .send({
      type: 'about:blank',
      title: TITLES[status] ?? TITLES[500],
      status,
      ...(detail ? { detail } : {}),
      requestId: request.id,
    });
}

function statusOf(error: unknown): number {
  if (error instanceof HttpProblem) return error.status;
  const candidate = (error as { statusCode?: unknown }).statusCode;
  if (typeof candidate === 'number' && candidate >= 400 && candidate < 500) return candidate;
  return 500;
}

export function installProblemHandling(
  app: FastifyInstance,
  options: { serveWebApp: (request: FastifyRequest, reply: FastifyReply) => boolean },
): void {
  app.setErrorHandler((error, request, reply) => {
    const status = statusOf(error);
    if (status >= 500) {
      request.log.error({ err: error }, 'Error no controlado');
    } else {
      request.log.info({ status }, 'Solicitud rechazada');
    }
    // Solo los problemas propios pueden llevar detalle; los mensajes de librerías nunca salen.
    const detail = error instanceof HttpProblem ? error.detail : undefined;
    return sendProblem(request, reply, status, detail);
  });

  app.setNotFoundHandler((request, reply) => {
    if (options.serveWebApp(request, reply)) return reply;
    return sendProblem(request, reply, 404);
  });
}
