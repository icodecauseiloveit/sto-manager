from collections.abc import AsyncIterator
from pathlib import Path

import pytest
from fastapi import APIRouter
from pydantic import BaseModel

from sto_api.http.authorization import PUBLIC, secure_router
from sto_api.http.problems import HttpProblem
from sto_api.http.rate_limit import RateLimitMiddleware, RateLimitSettings
from tests.conftest import client_for, make_app


def router_with_test_routes() -> APIRouter:
    router = secure_router()

    class Echo(BaseModel):
        name: str = ""

    @router.get("/api/falla", dependencies=[PUBLIC])
    async def fails() -> None:
        raise RuntimeError("detalle interno: tabla users en 10.0.0.5")

    @router.get("/api/conflicto", dependencies=[PUBLIC])
    async def conflict() -> None:
        raise HttpProblem(409, "Luis cambió esta actividad hace 2 minutos.")

    @router.post("/api/eco", dependencies=[PUBLIC])
    async def echo(_body: Echo) -> dict[str, bool]:
        return {"recibido": True}

    return router


async def test_cabeceras_de_seguridad_en_las_respuestas_de_la_api() -> None:
    async with client_for(make_app()) as client:
        response = await client.get("/api/health")
    h = response.headers
    assert "default-src 'none'" in h["content-security-policy"]
    assert "script-src 'self'" in h["content-security-policy"]
    assert "frame-ancestors 'none'" in h["content-security-policy"]
    assert h["strict-transport-security"] == "max-age=63072000; includeSubDomains"
    assert h["x-content-type-options"] == "nosniff"
    assert h["referrer-policy"] == "strict-origin-when-cross-origin"
    assert h["cross-origin-opener-policy"] == "same-origin"
    assert h["cross-origin-resource-policy"] == "same-origin"
    assert h["permissions-policy"] == "camera=(), microphone=(), geolocation=(), payment=()"
    assert h["cache-control"] == "no-store"
    assert "x-powered-by" not in h


async def test_las_respuestas_de_error_interno_tambien_llevan_cabeceras() -> None:
    app = make_app(routers=[router_with_test_routes()])
    async with client_for(app, raise_exceptions=False) as client:
        response = await client.get("/api/falla")
    assert response.status_code == 500
    assert response.headers["x-content-type-options"] == "nosniff"
    assert "default-src 'none'" in response.headers["content-security-policy"]


async def test_salud_responde_200_cuando_la_base_de_datos_responde() -> None:
    async with client_for(make_app()) as client:
        response = await client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "checks": {"database": "up"}}


async def test_salud_responde_503_cuando_la_base_de_datos_no_responde() -> None:
    async with client_for(make_app(database_up=False)) as client:
        response = await client.get("/api/health")
    assert response.status_code == 503
    assert response.json() == {"status": "degradado", "checks": {"database": "down"}}


async def test_un_servidor_no_esperado_en_host_se_rechaza_con_421() -> None:
    async with client_for(make_app()) as client:
        response = await client.get("/api/health", headers={"Host": "atacante.example"})
    assert response.status_code == 421
    assert "application/problem+json" in response.headers["content-type"]


async def test_ruta_desconocida_de_la_api_responde_404_como_problema() -> None:
    async with client_for(make_app()) as client:
        response = await client.get("/api/no-existe")
    assert response.status_code == 404
    assert "application/problem+json" in response.headers["content-type"]
    body = response.json()
    assert body["type"] == "about:blank"
    assert body["status"] == 404
    assert len(body["requestId"]) == 36


async def test_un_error_interno_no_expone_mensaje_ni_traza() -> None:
    app = make_app(routers=[router_with_test_routes()])
    async with client_for(app, raise_exceptions=False) as client:
        response = await client.get("/api/falla")
    assert response.status_code == 500
    for leaked in ("detalle interno", "10.0.0.5", "Traceback", "RuntimeError"):
        assert leaked not in response.text


async def test_un_json_mal_formado_responde_400_sin_repetir_la_entrada() -> None:
    app = make_app(routers=[router_with_test_routes()])
    async with client_for(app) as client:
        response = await client.post(
            "/api/eco", content='{"<script>": ', headers={"content-type": "application/json"}
        )
    assert response.status_code == 400
    assert "<script>" not in response.text


async def test_un_valor_de_tipo_incorrecto_responde_400_sin_repetir_la_entrada() -> None:
    app = make_app(routers=[router_with_test_routes()])
    async with client_for(app) as client:
        response = await client.post("/api/eco", json={"name": ["<script>alert(1)</script>"]})
    assert response.status_code == 400
    assert "<script>" not in response.text


async def test_un_cuerpo_de_mas_de_1_mib_se_rechaza_con_413() -> None:
    app = make_app(routers=[router_with_test_routes()])
    async with client_for(app) as client:
        response = await client.post("/api/eco", json={"relleno": "x" * 1_100_000})
    assert response.status_code == 413


async def test_un_cuerpo_grande_sin_content_length_tambien_se_rechaza() -> None:
    async def chunks() -> AsyncIterator[bytes]:
        for _ in range(12):
            yield b"x" * 100_000

    app = make_app(routers=[router_with_test_routes()])
    async with client_for(app) as client:
        response = await client.post(
            "/api/eco", content=chunks(), headers={"content-type": "application/json"}
        )
    assert response.status_code == 413


async def test_los_problemas_propios_conservan_su_detalle() -> None:
    app = make_app(routers=[router_with_test_routes()])
    async with client_for(app) as client:
        response = await client.get("/api/conflicto")
    assert response.status_code == 409
    assert response.json()["detail"] == "Luis cambió esta actividad hace 2 minutos."


async def test_responde_429_como_problema_con_retry_after_al_superar_el_limite() -> None:
    app = make_app(rate_limit=RateLimitSettings(max_requests=3, window_seconds=60))
    async with client_for(app) as client:
        for _ in range(3):
            assert (await client.get("/api/health")).status_code == 200
        blocked = await client.get("/api/health")
    assert blocked.status_code == 429
    assert "application/problem+json" in blocked.headers["content-type"]
    assert int(blocked.headers["retry-after"]) >= 1


async def test_el_limite_se_reinicia_al_terminar_la_ventana() -> None:
    now = 0.0
    calls: list[str] = []

    async def inner(scope: object, receive: object, send: object) -> None:
        calls.append("ok")

    middleware = RateLimitMiddleware(
        inner, RateLimitSettings(max_requests=1, window_seconds=10), clock=lambda: now
    )
    scope = {"type": "http", "client": ("10.0.0.1", 1), "state": {}}

    sent: list[dict[str, object]] = []

    async def send(message: dict[str, object]) -> None:
        sent.append(message)

    async def receive() -> dict[str, object]:
        return {"type": "http.request"}

    await middleware(scope, receive, send)  # type: ignore[arg-type]
    await middleware(scope, receive, send)  # type: ignore[arg-type]
    assert calls == ["ok"]
    assert sent[0]["status"] == 429
    now = 11.0
    await middleware(scope, receive, send)  # type: ignore[arg-type]
    assert calls == ["ok", "ok"]


@pytest.fixture
def dist(tmp_path: Path) -> Path:
    root = tmp_path / "dist"
    (root / "assets").mkdir(parents=True)
    (root / "index.html").write_text("<!doctype html><title>STO Manager</title>")
    (root / "assets" / "index-abc123.js").write_text("console.log(1)")
    (root / ".env").write_text("SECRETO=1")
    (tmp_path / "secreto.txt").write_text("fuera de la web")
    return root


async def test_entrega_index_html_en_las_rutas_del_cliente_con_csp(dist: Path) -> None:
    async with client_for(make_app(web_dist_dir=dist)) as client:
        response = await client.get("/paradas/123")
    assert response.status_code == 200
    assert "STO Manager" in response.text
    assert "script-src 'self'" in response.headers["content-security-policy"]
    assert response.headers["cache-control"] == "no-cache"


async def test_guarda_en_cache_por_un_ano_los_archivos_con_hash(dist: Path) -> None:
    async with client_for(make_app(web_dist_dir=dist)) as client:
        response = await client.get("/assets/index-abc123.js")
    assert response.status_code == 200
    assert response.headers["cache-control"] == "public, max-age=31536000, immutable"


async def test_no_devuelve_index_html_para_archivos_inexistentes_ni_para_la_api(
    dist: Path,
) -> None:
    async with client_for(make_app(web_dist_dir=dist)) as client:
        assert (await client.get("/assets/falta.js")).status_code == 404
        assert (await client.get("/api/falta")).status_code == 404
        assert (await client.post("/api/falta")).status_code == 404


async def test_fuera_de_api_solo_se_permite_leer(dist: Path) -> None:
    async with client_for(make_app(web_dist_dir=dist)) as client:
        response = await client.post("/paradas/123")
    assert response.status_code == 405
    assert "application/problem+json" in response.headers["content-type"]


async def test_no_sirve_archivos_ocultos_ni_sale_de_la_carpeta(dist: Path) -> None:
    async with client_for(make_app(web_dist_dir=dist)) as client:
        hidden = await client.get("/.env")
        traversal = await client.get("/..%2fsecreto.txt")
        encoded = await client.get("/%2e%2e/secreto.txt")
    for response in (hidden, traversal, encoded):
        assert "SECRETO" not in response.text
        assert "fuera de la web" not in response.text
    assert hidden.status_code == 404
