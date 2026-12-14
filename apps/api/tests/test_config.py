import base64
import secrets
from collections.abc import Mapping

import pytest

from sto_api.config import PLACEHOLDER, ConfigError, load_config


def key(size: int = 32) -> str:
    return base64.b64encode(secrets.token_bytes(size)).decode()


def valid_env(**overrides: str | None) -> dict[str, str]:
    env: dict[str, str | None] = {
        "APP_ENV": "development",
        "APP_ORIGIN": "https://sto.localhost:5443",
        "DB_HOST": "127.0.0.1",
        "DB_NAME": "sto_manager",
        "DB_APP_PASSWORD": secrets.token_urlsafe(24),
        "HMAC_KEY": key(),
        "FIELD_ENCRYPTION_KEK": key(),
        **overrides,
    }
    return {name: value for name, value in env.items() if value is not None}


def problems_of(env: Mapping[str, str]) -> list[str]:
    with pytest.raises(ConfigError) as error:
        load_config(env)
    return error.value.problems


def test_acepta_una_configuracion_completa_y_aplica_valores_seguros_por_defecto() -> None:
    config = load_config(valid_env())
    assert (config.api_host, config.api_port) == ("127.0.0.1", 3000)
    assert config.db_app_user == "sto_app"
    assert config.db_ssl is False
    assert len(config.hmac_key) == 32
    assert config.app_origin == "https://sto.localhost:5443"
    assert config.allowed_hosts == {"sto.localhost", "127.0.0.1", "localhost"}


def test_se_niega_a_arrancar_con_los_valores_de_ejemplo() -> None:
    problems = problems_of(valid_env(DB_APP_PASSWORD=PLACEHOLDER, HMAC_KEY=PLACEHOLDER))
    for name in ("DB_APP_PASSWORD", "HMAC_KEY"):
        assert f"{name}: tiene el valor de ejemplo {PLACEHOLDER}" in problems


def test_nunca_incluye_el_valor_de_un_secreto_en_el_mensaje_de_error() -> None:
    secret = secrets.token_hex(4)  # 8 caracteres: menos del mínimo
    with pytest.raises(ConfigError) as error:
        load_config(valid_env(DB_APP_PASSWORD=secret))
    assert "DB_APP_PASSWORD" in str(error.value)
    assert secret not in str(error.value)


def test_una_clave_invalida_tampoco_se_muestra() -> None:
    bad = "esto no es base64 !!" + secrets.token_hex(4)
    with pytest.raises(ConfigError) as error:
        load_config(valid_env(HMAC_KEY=bad))
    assert "HMAC_KEY" in str(error.value)
    assert bad not in str(error.value)


def test_exige_claves_de_al_menos_32_bytes() -> None:
    problems = problems_of(valid_env(HMAC_KEY=key(16)))
    assert any(problem.startswith("HMAC_KEY:") for problem in problems)


def test_exige_que_las_dos_claves_sean_distintas() -> None:
    shared = key()
    problems = problems_of(valid_env(HMAC_KEY=shared, FIELD_ENCRYPTION_KEK=shared))
    assert "HMAC_KEY y FIELD_ENCRYPTION_KEK: deben ser claves distintas" in problems


def test_exige_https_en_produccion() -> None:
    problems = problems_of(valid_env(APP_ENV="production", APP_ORIGIN="http://sto.example.com"))
    assert "APP_ORIGIN: en producción debe usar https://" in problems


def test_informa_las_variables_que_faltan() -> None:
    problems = problems_of(valid_env(DB_HOST=None))
    assert any(problem.startswith("DB_HOST:") for problem in problems)


def test_rechaza_un_entorno_desconocido_y_un_puerto_fuera_de_rango() -> None:
    problems = problems_of(valid_env(APP_ENV="staging", API_PORT="70000"))
    assert any(problem.startswith("APP_ENV:") for problem in problems)
    assert any(problem.startswith("API_PORT:") for problem in problems)
