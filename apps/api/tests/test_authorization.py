import pytest
from fastapi import APIRouter, FastAPI

from sto_api.http.authorization import (
    PUBLIC,
    AuthContext,
    RouteSecurityError,
    require,
    secure_router,
    verify_routes,
)
from sto_api.security.permissions import Permission
from tests.conftest import client_for, make_app


def user(*permissions: Permission) -> AuthContext:
    return AuthContext("u-1", "org-1", frozenset(permissions))


def test_impide_declarar_una_ruta_de_api_sin_permiso() -> None:
    router = secure_router()
    with pytest.raises(RouteSecurityError, match="sin permiso declarado"):
        router.add_api_route("/api/actividades", lambda: [], methods=["GET"])


def test_impide_usar_un_router_comun_que_no_pasa_por_la_comprobacion() -> None:
    router = APIRouter()
    router.add_api_route("/api/actividades", lambda: [], methods=["GET"])
    with pytest.raises(RouteSecurityError, match="secure_router"):
        make_app(routers=[router])


def test_impide_declarar_un_permiso_que_no_esta_en_el_catalogo() -> None:
    with pytest.raises(ValueError, match=r"actividad\.todo"):
        require("actividad.todo")  # type: ignore[arg-type]


def test_impide_que_una_ruta_sea_publica_y_exija_permiso_a_la_vez() -> None:
    router = secure_router()
    with pytest.raises(RouteSecurityError, match="pública y exigir permiso"):
        router.add_api_route(
            "/api/mixta",
            lambda: [],
            methods=["GET"],
            dependencies=[PUBLIC, require(Permission.ACTIVITY_VIEW)],
        )


def test_impide_rutas_de_escritura_fuera_de_api() -> None:
    router = secure_router()
    with pytest.raises(RouteSecurityError, match="solo se permiten rutas de lectura"):
        router.add_api_route("/guardar", lambda: {}, methods=["POST"], dependencies=[PUBLIC])


def test_impide_rutas_agregadas_directamente_a_la_aplicacion() -> None:
    app = FastAPI()
    app.state.secured_routes = set()

    @app.get("/api/suelta")
    async def loose() -> None: ...

    with pytest.raises(RouteSecurityError, match="secure_router"):
        verify_routes(app)


def protected_router() -> APIRouter:
    router = secure_router()

    @router.patch(
        "/api/actividades/{activity_id}", dependencies=[require(Permission.ACTIVITY_EDIT)]
    )
    async def edit(activity_id: str) -> dict[str, bool]:
        return {"ok": bool(activity_id)}

    return router


async def test_responde_401_sin_sesion() -> None:
    async with client_for(make_app(routers=[protected_router()])) as client:
        response = await client.patch("/api/actividades/1")
    assert response.status_code == 401
    assert "application/problem+json" in response.headers["content-type"]


async def test_responde_403_si_la_sesion_no_tiene_el_permiso() -> None:
    app = make_app(routers=[protected_router()], auth=user(Permission.ACTIVITY_VIEW))
    async with client_for(app) as client:
        response = await client.patch("/api/actividades/1")
    assert response.status_code == 403


async def test_deja_pasar_cuando_la_sesion_tiene_el_permiso() -> None:
    app = make_app(routers=[protected_router()], auth=user(Permission.ACTIVITY_EDIT))
    async with client_for(app) as client:
        response = await client.patch("/api/actividades/1")
    assert response.status_code == 200
    assert response.json() == {"ok": True}
