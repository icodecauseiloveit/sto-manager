"""Errores como "detalles de problema" (RFC 9457).

Sin trazas, rutas ni mensajes internos (docs/PLANIFICACION.md §7.8). Cada respuesta lleva el
identificador de la solicitud para que la persona pueda citarlo a soporte.
"""

from collections.abc import Mapping
from http import HTTPStatus
from typing import Any

from starlette.responses import JSONResponse

TITLES: Mapping[int, str] = {
    400: "La solicitud no es válida.",
    401: "Inicie sesión para continuar.",
    403: "No tiene permiso para esta acción.",
    404: "No encontramos lo que buscaba.",
    405: "Este método no está permitido aquí.",
    409: "Hay un cambio más reciente. Revise antes de guardar.",
    413: "La solicitud es demasiado grande.",
    415: "Tipo de contenido no admitido.",
    421: "El servidor no atiende esta dirección.",
    429: "Demasiadas solicitudes. Espere un momento e intente de nuevo.",
    500: "Ocurrió un error interno. Cite el identificador de la solicitud a soporte.",
    503: "El servicio no está disponible en este momento.",
}

PROBLEM_MEDIA_TYPE = "application/problem+json"


class HttpProblem(Exception):  # noqa: N818 - el nombre describe el concepto de RFC 9457
    """Problema propio: es el único tipo de error cuyo detalle puede llegar a la persona."""

    def __init__(self, status: int, detail: str | None = None) -> None:
        super().__init__(TITLES.get(status, TITLES[500]))
        self.status = status
        self.detail = detail


def unauthorized() -> HttpProblem:
    return HttpProblem(HTTPStatus.UNAUTHORIZED)


def forbidden() -> HttpProblem:
    return HttpProblem(HTTPStatus.FORBIDDEN)


def not_found() -> HttpProblem:
    return HttpProblem(HTTPStatus.NOT_FOUND)


def problem_body(status: int, request_id: str, detail: str | None = None) -> dict[str, Any]:
    body: dict[str, Any] = {
        "type": "about:blank",
        "title": TITLES.get(status, TITLES[500]),
        "status": status,
    }
    if detail:
        body["detail"] = detail
    body["requestId"] = request_id
    return body


def problem_response(
    status: int,
    request_id: str,
    detail: str | None = None,
    headers: Mapping[str, str] | None = None,
) -> JSONResponse:
    return JSONResponse(
        problem_body(status, request_id, detail),
        status_code=status,
        media_type=PROBLEM_MEDIA_TYPE,
        headers={"Cache-Control": "no-store", **(headers or {})},
    )
