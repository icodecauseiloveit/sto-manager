"""Punto de entrada: `python -m sto_api`.

Falla cerrado (docs/PLANIFICACION.md §7.8): una configuración inválida termina el proceso con
código 1 antes de abrir ningún puerto; systemd (o la persona que desarrolla) lo reinicia en un
estado conocido.
"""

import argparse
import os
import sys
from pathlib import Path

import uvicorn
from dotenv import dotenv_values

from sto_api.config import AppEnv, ConfigError, Settings, load_config
from sto_api.logging_setup import configure_logging, get_logger

APP_FACTORY = "sto_api.__main__:create_application"
SHUTDOWN_GRACE_SECONDS = 20


def read_config() -> Settings:
    try:
        return load_config(os.environ)
    except ConfigError as error:
        print(error, file=sys.stderr)
        raise SystemExit(1) from None


def create_application() -> object:
    """Fábrica que usa uvicorn: lee la configuración, prepara el registro y arma la aplicación."""
    from sto_api.app import AppDependencies, build_app  # noqa: PLC0415
    from sto_api.db import DatabaseSettings, create_database_engine, is_database_reachable  # noqa: PLC0415

    config = read_config()
    configure_logging(config.log_level, json_output=config.app_env is AppEnv.PRODUCTION)
    engine = create_database_engine(
        DatabaseSettings(
            host=config.db_host,
            port=config.db_port,
            database=config.db_name,
            user=config.db_app_user,
            password=config.db_app_password.get_secret_value(),
            ssl=config.db_ssl,
        )
    )
    default_dist = Path(__file__).resolve().parents[4] / "apps" / "web" / "dist"
    web_dist = config.web_dist_dir or (
        default_dist if config.app_env is AppEnv.PRODUCTION else None
    )
    get_logger().info("arranque", entorno=config.app_env.value)
    return build_app(
        AppDependencies(
            allowed_hosts=config.allowed_hosts,
            is_database_reachable=lambda: is_database_reachable(engine),
            web_dist_dir=web_dist,
            on_shutdown=engine.dispose,
        )
    )


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(prog="sto_api")
    parser.add_argument("--env-file", type=Path, help="archivo .env (solo para desarrollo)")
    parser.add_argument("--reload", action="store_true", help="reinicia al cambiar el código")
    args = parser.parse_args(argv)

    if args.env_file is not None:
        # Las variables ya definidas en el entorno tienen prioridad sobre el archivo.
        for key, value in dotenv_values(args.env_file).items():
            if value is not None:
                os.environ.setdefault(key, value)

    config = read_config()
    uvicorn.run(
        APP_FACTORY,
        factory=True,
        host=config.api_host,
        port=config.api_port,
        reload=args.reload,
        reload_dirs=[str(Path(__file__).parent)] if args.reload else None,
        # Solo se confía en el proxy local (Vite en desarrollo, Caddy en producción).
        proxy_headers=True,
        forwarded_allow_ips="127.0.0.1",
        server_header=False,
        date_header=True,
        log_config=None,
        access_log=False,
        timeout_graceful_shutdown=SHUTDOWN_GRACE_SECONDS,
        loop="asyncio",
    )


if __name__ == "__main__":
    main()
