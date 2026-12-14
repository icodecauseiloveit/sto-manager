from sto_api.logging_setup import REDACTED, redact


def test_redacta_claves_sensibles_en_cualquier_nivel() -> None:
    event = {
        "event": "solicitud",
        "headers": {"Authorization": "Bearer abc", "Cookie": "sid=1", "accept": "*/*"},
        "usuarios": [{"password": "no-se-ve", "nombre": "Ana"}],
        "x-sto-csrf": "t",
        "apiKey": "stok_x",
    }
    result = redact(event)
    assert result["headers"] == {"Authorization": REDACTED, "Cookie": REDACTED, "accept": "*/*"}
    assert result["usuarios"] == [{"password": REDACTED, "nombre": "Ana"}]
    assert result["x-sto-csrf"] == REDACTED
    assert result["apiKey"] == REDACTED
    assert result["event"] == "solicitud"
