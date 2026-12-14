"""Construcción de la aplicación.

El orden importa: los middlewares son una cebolla; el de afuera ve primero cada solicitud.
Todos envuelven a FastAPI desde afuera para cubrir también las respuestas de error 500.
"""

from collections.abc import AsyncIterator, Awaitable, Callable, Collection, Sequence
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from pathlib import Path
from typing import cast

from fastapi import APIRouter, FastAPI, Request
from fastapi.exceptions import RequestValidationError
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.responses import Response

from sto_api.http.asgi import ASGIApp
from sto_api.http.authorization import (
    AuthResolver,
    install_router,
    no_sessions,
    verify_routes,
)
from sto_api.http.body_limit import ONE_MEBIBYTE, BodyLimitMiddleware
from sto_api.http.host_check import HostCheckMiddleware
from sto_api.http.problems import HttpProblem, problem_response
from sto_api.http.rate_limit import DEFAULT_RATE_LIMIT, RateLimitMiddleware, RateLimitSettings
from sto_api.http.request_context import RequestContextMiddleware
from sto_api.http.security_headers import SecurityHeadersMiddleware
from sto_api.http.web_app import create_web_app
from sto_api.logging_setup import get_logger
from sto_api.routes import health

_log = get_logger("sto_api.app")


@dataclass(frozen=True)
class AppDependencies:
    allowed_hosts: Collection[str]
    is_database_reachable: Callable[[], Awaitable[bool]]
    web_dist_dir: Path | None = None
    #: Hasta F1 nadie tiene sesión; las pruebas inyectan un resolvedor propio.
    resolve_auth: AuthResolver = no_sessions
    #: Las pruebas usan un límite bajo para verificar la respuesta 429.
    rate_limit: RateLimitSettings = DEFAULT_RATE_LIMIT
    max_body_bytes: int = ONE_MEBIBYTE
    on_shutdown: Callable[[], Awaitable[None]] | None = None
    #: Rutas adicionales: las pruebas registran las suyas y, desde F1, los módulos las reales.
    routers: Sequence[APIRouter] = field(default_factory=tuple)


def _request_id(request: Request) -> str:
    value = request.scope.get("state", {}).get("request_id")
    return value if isinstance(value, str) else "desconocido"


def _install_problem_handling(app: FastAPI) -> None:
    async def on_problem(request: Request, error: Exception) -> Response:
        problem = cast("HttpProblem", error)
        return problem_response(problem.status, _request_id(request), problem.detail)

    async def on_http_error(request: Request, error: Exception) -> Response:
        http_error = cast("StarletteHTTPException", error)
        # Los mensajes de las bibliotecas nunca salen: solo los problemas propios llevan detalle.
        headers = {k: v for k, v in (http_error.headers or {}).items() if k.lower() == "allow"}
        return problem_response(http_error.status_code, _request_id(request), headers=headers)

    async def on_invalid_input(request: Request, _error: Exception) -> Response:
        # No se repite la entrada: podría contener datos sensibles o código malicioso.
        return problem_response(400, _request_id(request))

    async def on_unexpected(request: Request, error: Exception) -> Response:
        _log.error("error_no_controlado", exc_info=error)
        return problem_response(500, _request_id(request))

    app.add_exception_handler(HttpProblem, on_problem)
    app.add_exception_handler(StarletteHTTPException, on_http_error)
    app.add_exception_handler(RequestValidationError, on_invalid_input)
    app.add_exception_handler(Exception, on_unexpected)


def build_app(deps: AppDependencies) -> ASGIApp:
    @asynccontextmanager
    async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
        yield
        if deps.on_shutdown is not None:
            await deps.on_shutdown()

    # Sin documentación interactiva ni esquema público: la CSP la bloquearía y revelaría rutas.
    app = FastAPI(
        title="STO Manager",
        lifespan=lifespan,
        docs_url=None,
        redoc_url=None,
        openapi_url=None,
    )
    app.state.is_database_reachable = deps.is_database_reachable
    app.state.resolve_auth = deps.resolve_auth
    app.state.secured_routes = set()

    _install_problem_handling(app)
    install_router(app, health.router)
    for router in deps.routers:
        install_router(app, router)
    # El servicio de archivos va al final: las rutas de la API tienen prioridad.
    web = create_web_app(deps.web_dist_dir)
    if web is not None:
        app.mount("/", web, name="web")

    verify_routes(app)

    stack: ASGIApp = app
    stack = BodyLimitMiddleware(stack, deps.max_body_bytes)
    # El límite se evalúa antes de resolver la sesión, que es la parte costosa de cada solicitud.
    stack = RateLimitMiddleware(stack, deps.rate_limit)
    stack = HostCheckMiddleware(stack, deps.allowed_hosts)
    stack = SecurityHeadersMiddleware(stack)
    return RequestContextMiddleware(stack)
