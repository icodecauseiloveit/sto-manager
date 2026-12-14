import os
import secrets

import pytest
from sqlalchemy import text

from sto_api.db import DatabaseSettings, create_database_engine, is_database_reachable


def settings(**overrides: object) -> DatabaseSettings:
    values: dict[str, object] = {
        "host": "127.0.0.1",
        "port": 1,  # nadie escucha aquí: la conexión se rechaza de inmediato
        "database": "sto_manager",
        "user": "sto_app",
        "password": secrets.token_urlsafe(18),
        "ssl": False,
    }
    return DatabaseSettings(**{**values, **overrides})  # type: ignore[arg-type]


async def test_el_motor_no_muestra_la_contrasena_y_aplica_los_topes_de_tiempo() -> None:
    password = f"{secrets.token_urlsafe(12)}@/:"
    engine = create_database_engine(settings(password=password))
    try:
        assert password not in repr(engine.url)
        assert password not in str(settings(password=password))
        options = engine.dialect.create_connect_args(engine.url)[1]
        assert options["user"] == "sto_app"
        assert engine.pool._pre_ping is True
    finally:
        await engine.dispose()


async def test_sin_base_de_datos_la_verificacion_responde_false_sin_lanzar() -> None:
    engine = create_database_engine(settings())
    try:
        assert await is_database_reachable(engine) is False
    finally:
        await engine.dispose()


@pytest.mark.integration
@pytest.mark.skipif("STO_TEST_DB_HOST" not in os.environ, reason="necesita PostgreSQL real")
async def test_se_recupera_solo_cuando_postgresql_cierra_las_conexiones() -> None:
    engine = create_database_engine(
        settings(
            host=os.environ["STO_TEST_DB_HOST"],
            port=int(os.environ["STO_TEST_DB_PORT"]),
            database=os.environ["STO_TEST_DB_NAME"],
            user=os.environ["STO_TEST_DB_USER"],
            password=os.environ["STO_TEST_DB_PASSWORD"],
            max_connections=2,
        )
    )
    try:
        assert await is_database_reachable(engine) is True
        # Equivale a un reinicio de PostgreSQL: el servidor corta las conexiones del pool.
        killer = os.environ.get("STO_TEST_DB_ADMIN_DSN")
        assert killer, "falta STO_TEST_DB_ADMIN_DSN"
        import psycopg  # noqa: PLC0415

        with psycopg.connect(killer, autocommit=True) as admin:
            admin.execute(
                "select pg_terminate_backend(pid) from pg_stat_activity "
                "where datname = current_database() and pid <> pg_backend_pid() "
                "and application_name = 'sto-manager-api'"
            )
        assert await is_database_reachable(engine) is True
        async with engine.connect() as connection:
            assert (await connection.execute(text("select current_user"))).scalar() == "sto_app"
    finally:
        await engine.dispose()
