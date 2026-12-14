"""Configuración validada al arrancar (docs/PLANIFICACION.md §10.5).

Si falta algo, tiene el valor de ejemplo CAMBIAR o es débil, la API no arranca.
Los mensajes de error nombran la variable y nunca muestran su valor.
"""

import base64
import binascii
import re
from collections.abc import Mapping
from enum import StrEnum
from pathlib import Path
from typing import Annotated, Literal
from urllib.parse import urlsplit

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    SecretStr,
    ValidationError,
    field_validator,
    model_validator,
)

PLACEHOLDER = "CAMBIAR"
MIN_KEY_BYTES = 32
DEFAULT_API_PORT = 3000
DEFAULT_DB_PORT = 5432

LogLevel = Literal["fatal", "error", "warn", "info", "debug", "trace", "silent"]
Port = Annotated[int, Field(ge=1, le=65_535)]


class AppEnv(StrEnum):
    DEVELOPMENT = "development"
    TEST = "test"
    PRODUCTION = "production"


class Settings(BaseModel):
    """Variables de entorno ya validadas; cada campo es el nombre de la variable en minúsculas."""

    model_config = ConfigDict(frozen=True, extra="ignore", hide_input_in_errors=True)

    app_env: AppEnv
    log_level: LogLevel = "info"
    app_origin: str
    api_host: str = Field(default="127.0.0.1", min_length=1)
    api_port: Port = DEFAULT_API_PORT
    db_host: str = Field(min_length=1)
    db_port: Port = DEFAULT_DB_PORT
    db_name: str = Field(pattern=r"^[a-z_][a-z0-9_]{0,62}$")
    db_app_user: str = Field(default="sto_app", min_length=1)
    db_app_password: SecretStr = Field(min_length=16)
    db_ssl: bool = False
    hmac_key: bytes = Field(repr=False)
    field_encryption_kek: bytes = Field(repr=False)
    web_dist_dir: Path | None = None

    @field_validator("app_origin")
    @classmethod
    def _origin(cls, value: str) -> str:
        parts = urlsplit(value)
        if parts.scheme not in {"http", "https"} or not parts.hostname:
            raise ValueError("debe ser una URL http(s) con servidor")
        return f"{parts.scheme}://{parts.netloc}"

    @field_validator("hmac_key", "field_encryption_kek", mode="before")
    @classmethod
    def _base64_key(cls, value: object) -> bytes:
        message = f"debe ser una clave de al menos {MIN_KEY_BYTES} bytes en base64"
        if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9+/]+={0,2}", value):
            raise ValueError(message)
        try:
            decoded = base64.b64decode(value, validate=True)
        except binascii.Error:
            raise ValueError(message) from None
        if len(decoded) < MIN_KEY_BYTES:
            raise ValueError(message)
        return decoded

    @model_validator(mode="after")
    def _cross_checks(self) -> Settings:
        problems: list[str] = []
        if self.app_env is AppEnv.PRODUCTION and not self.app_origin.startswith("https://"):
            problems.append("APP_ORIGIN: en producción debe usar https://")
        if self.hmac_key == self.field_encryption_kek:
            problems.append("HMAC_KEY y FIELD_ENCRYPTION_KEK: deben ser claves distintas")
        if problems:
            raise ValueError("\n".join(problems))
        return self

    @property
    def allowed_hosts(self) -> frozenset[str]:
        """Nombres de servidor aceptados: el público y los locales para el monitoreo."""
        public = urlsplit(self.app_origin).hostname or ""
        return frozenset({public, "127.0.0.1", "localhost"})


class ConfigError(Exception):
    def __init__(self, problems: list[str]) -> None:
        lines = [
            "La configuración no es válida; la API no arranca.",
            *(f"  - {problem}" for problem in problems),
            'Revise su archivo .env (puede crearlo con "pnpm setup:env").',
        ]
        super().__init__("\n".join(lines))
        self.problems = problems


def _env_name(loc: tuple[int | str, ...]) -> str:
    return str(loc[0]).upper() if loc else ""


def load_config(source: Mapping[str, str]) -> Settings:
    known = {name.upper() for name in Settings.model_fields}
    problems = [
        f"{key}: tiene el valor de ejemplo {PLACEHOLDER}"
        for key in sorted(known)
        if PLACEHOLDER in source.get(key, "")
    ]
    flagged = {problem.split(":", 1)[0] for problem in problems}

    values = {key.lower(): value for key, value in source.items() if key in known}
    try:
        return Settings.model_validate(values) if not problems else _raise(problems)
    except ValidationError as error:
        for issue in error.errors():
            name = _env_name(issue["loc"])
            if name in flagged:
                continue
            if not name:
                # Reglas que cruzan variables: el mensaje ya trae el nombre de cada variable.
                message = issue["msg"].removeprefix("Value error, ")
                problems.extend(message.splitlines())
            elif issue["type"] in {"missing", "string_type", "bool_type", "int_type"}:
                problems.append(f"{name}: falta o no es válida")
            else:
                problems.append(f"{name}: {issue['msg'].removeprefix('Value error, ')}")
        raise ConfigError(problems) from None


def _raise(problems: list[str]) -> Settings:
    raise ConfigError(problems)
