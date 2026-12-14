from dataclasses import dataclass, field

from sqlalchemy import URL
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

# Tiempos máximos del rol de aplicación (§7.7); el rol en PostgreSQL tiene los mismos topes.
STATEMENT_TIMEOUT_MS = 5_000
IDLE_IN_TRANSACTION_TIMEOUT_MS = 10_000
CONNECTION_TIMEOUT_S = 3
RECYCLE_AFTER_S = 1_800


@dataclass(frozen=True)
class DatabaseSettings:
    host: str
    port: int
    database: str
    user: str
    password: str = field(repr=False)
    #: TLS obligatorio, con verificación del certificado, cuando la base está en otro equipo (§8.3).
    ssl: bool
    application_name: str = "sto-manager-api"
    max_connections: int = 10


def create_database_engine(settings: DatabaseSettings) -> AsyncEngine:
    """Crea el motor con un pool que verifica cada conexión antes de usarla.

    Si PostgreSQL cierra conexiones inactivas (reinicio, mantenimiento), `pool_pre_ping`
    descarta la conexión rota y abre otra: la API se recupera sola, sin reiniciarse.
    """
    url = URL.create(
        "postgresql+psycopg",
        username=settings.user,
        password=settings.password,
        host=settings.host,
        port=settings.port,
        database=settings.database,
    )
    return create_async_engine(
        url,
        pool_size=settings.max_connections,
        max_overflow=0,
        pool_timeout=CONNECTION_TIMEOUT_S,
        pool_recycle=RECYCLE_AFTER_S,
        pool_pre_ping=True,
        connect_args={
            "connect_timeout": CONNECTION_TIMEOUT_S,
            "application_name": settings.application_name,
            "sslmode": "verify-full" if settings.ssl else "disable",
            "options": (
                f"-c statement_timeout={STATEMENT_TIMEOUT_MS} "
                f"-c idle_in_transaction_session_timeout={IDLE_IN_TRANSACTION_TIMEOUT_MS}"
            ),
        },
    )
