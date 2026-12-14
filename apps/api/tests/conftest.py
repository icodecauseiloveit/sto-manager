import base64
import secrets
from collections.abc import AsyncIterator, Callable
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import pytest

from sto_api.app import AppDependencies, build_app
from sto_api.http.asgi import ASGIApp
from sto_api.http.authorization import AuthContext
from sto_api.logging_setup import configure_logging


@pytest.fixture(autouse=True, scope="session")
def _quiet_logging() -> None:
    configure_logging("silent", json_output=True)


def make_app(
    *,
    database_up: bool = True,
    web_dist_dir: Path | None = None,
    auth: AuthContext | None = None,
    **overrides: object,
) -> ASGIApp:
    async def reachable() -> bool:
        return database_up

    async def resolve(_request: object) -> AuthContext | None:
        return auth

    defaults: dict[str, object] = {
        "allowed_hosts": {"127.0.0.1"},
        "is_database_reachable": reachable,
        "web_dist_dir": web_dist_dir,
        "resolve_auth": resolve,
    }
    return build_app(AppDependencies(**{**defaults, **overrides}))  # type: ignore[arg-type]


@asynccontextmanager
async def client_for(
    app: ASGIApp, *, raise_exceptions: bool = True
) -> AsyncIterator[httpx.AsyncClient]:
    transport = httpx.ASGITransport(app=app, raise_app_exceptions=raise_exceptions)
    async with httpx.AsyncClient(transport=transport, base_url="http://127.0.0.1") as client:
        yield client


@pytest.fixture
def random_key() -> Callable[[int], str]:
    def make(size: int = 32) -> str:
        return base64.b64encode(secrets.token_bytes(size)).decode()

    return make
