"""Negación por defecto (docs/PLANIFICACION.md §6.6 y §6.8).

1. Toda ruta bajo /api DEBE declarar un permiso del catálogo (`require`) o marcarse pública
   (`PUBLIC`). Si no lo hace, la aplicación no arranca: es imposible olvidar proteger un endpoint.
2. Fuera de /api solo existen rutas de lectura (GET/HEAD) para los archivos de la web.
3. En cada solicitud: sin sesión → 401; sin el permiso de la función → 403.
   La autorización sobre el objeto concreto (404 si es ajeno) la hace cada módulo con RLS.

La declaración y la comprobación son la misma dependencia: lo que la ruta declara es
exactamente lo que se exige en la solicitud.

Cómo se comprueba: todas las rutas se crean con `secure_router()`, cuyas rutas validan sus reglas
al declararse (con la ruta completa, p. ej. "/api/actividades", y el acceso en
`dependencies=[...]`).
`install_router` rechaza cualquier router que no sea de ese tipo y `verify_routes` revisa el
resultado final de la aplicación. Se evita inspeccionar las estructuras internas de FastAPI para
que una actualización suya no pueda desactivar la comprobación en silencio.
"""

from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Any

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.params import Depends as DependsParam
from fastapi.routing import APIRoute
from starlette.routing import Mount

from sto_api.http.problems import forbidden, unauthorized
from sto_api.security.permissions import Permission

READ_ONLY_METHODS = frozenset({"GET", "HEAD"})
ACCESS_ATTRIBUTE = "__sto_access__"


class RouteSecurityError(Exception):
    """Una ruta no cumple las reglas de acceso; la aplicación se niega a arrancar."""


@dataclass(frozen=True)
class AuthContext:
    user_id: str
    organization_id: str
    permissions: frozenset[Permission]


AuthResolver = Callable[[Request], Awaitable[AuthContext | None]]


async def no_sessions(_request: Request) -> AuthContext | None:
    """Hasta F1 no hay sesiones: nadie está autenticado."""
    return None


@dataclass(frozen=True)
class _Access:
    public: bool = False
    permission: Permission | None = None


def _public_route() -> None:
    """Ruta accesible sin sesión. Debe ser la excepción y justificarse en el PR."""


setattr(_public_route, ACCESS_ATTRIBUTE, _Access(public=True))
PUBLIC: DependsParam = Depends(_public_route)


def require(permission: Permission) -> DependsParam:
    """Exige sesión y un permiso del catálogo."""

    required = Permission(permission)  # falla al declarar la ruta si no está en el catálogo

    async def check(request: Request) -> AuthContext:
        resolver: AuthResolver = request.app.state.resolve_auth
        auth = await resolver(request)
        if auth is None:
            raise unauthorized()
        if required not in auth.permissions:
            raise forbidden()
        request.state.auth = auth
        return auth

    setattr(check, ACCESS_ATTRIBUTE, _Access(permission=required))
    dependency: DependsParam = Depends(check)
    return dependency


def _is_api_path(path: str) -> bool:
    return path == "/api" or path.startswith("/api/")


def _accesses_of(dependencies: list[DependsParam]) -> list[_Access]:
    found: list[_Access] = []
    for dependency in dependencies:
        access = getattr(dependency.dependency, ACCESS_ATTRIBUTE, None)
        if isinstance(access, _Access):
            found.append(access)
    return found


class SecureAPIRoute(APIRoute):
    """Ruta que valida sus reglas de acceso en el momento de declararse."""

    def __init__(self, path: str, endpoint: Any, **kwargs: Any) -> None:
        methods = {method.upper() for method in kwargs.get("methods") or ["GET"]}
        label = f"{','.join(sorted(methods))} {path}"
        if not _is_api_path(path):
            if not methods <= READ_ONLY_METHODS:
                raise RouteSecurityError(
                    f"Fuera de /api solo se permiten rutas de lectura: {label}"
                )
        else:
            accesses = _accesses_of(list(kwargs.get("dependencies") or []))
            if any(a.public for a in accesses) and any(a.permission for a in accesses):
                raise RouteSecurityError(
                    f"Una ruta no puede ser pública y exigir permiso a la vez: {label}"
                )
            if not accesses:
                raise RouteSecurityError(
                    f"Ruta sin permiso declarado (negación por defecto): {label}"
                )
        super().__init__(path, endpoint, **kwargs)


def secure_router() -> APIRouter:
    """Único modo de crear routers: sus rutas exigen declarar acceso."""
    return APIRouter(route_class=SecureAPIRoute)


def install_router(app: FastAPI, router: APIRouter) -> None:
    if router.route_class is not SecureAPIRoute:
        raise RouteSecurityError("El router no se creó con secure_router() (negación por defecto)")
    before = list(app.routes)
    app.include_router(router)
    secured: set[int] = app.state.secured_routes
    secured.update(id(route) for route in app.routes if route not in before)


def verify_routes(app: FastAPI) -> None:
    """Falla al arrancar si alguna ruta de la aplicación no pasó por `secure_router`."""
    secured: set[int] = app.state.secured_routes
    for route in app.routes:
        if isinstance(route, SecureAPIRoute) or id(route) in secured:
            continue
        if isinstance(route, Mount) and route.path in {"", "/"}:
            continue  # archivos de la web: solo lectura y con su propio control (web_app.py)
        raise RouteSecurityError(
            f"Ruta no declarada con secure_router (negación por defecto): "
            f"{getattr(route, 'path', type(route).__name__)}"
        )
