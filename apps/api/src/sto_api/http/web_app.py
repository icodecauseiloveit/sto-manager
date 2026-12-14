"""Entrega de la aplicación web compilada desde el mismo origen.

En desarrollo la sirve Vite, así que esta función no registra nada. En producción:
- Los archivos de /assets llevan hash en el nombre y se guardan un año.
- Las rutas del cliente (por ejemplo /paradas/123) reciben index.html.
- Nada bajo /api llega aquí, ni los archivos ocultos, ni los métodos distintos de GET y HEAD.
"""

import re
from pathlib import Path

from starlette.exceptions import HTTPException
from starlette.responses import Response
from starlette.staticfiles import StaticFiles
from starlette.types import Receive, Scope, Send

from sto_api.logging_setup import get_logger

_log = get_logger("sto_api.web")
_LOOKS_LIKE_FILE = re.compile(r"\.[a-z0-9]+$", re.IGNORECASE)
_IMMUTABLE = "public, max-age=31536000, immutable"


class WebAppFiles(StaticFiles):
    def __init__(self, directory: Path) -> None:
        super().__init__(directory=directory, html=False, follow_symlink=False)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        path: str = scope["path"]
        if path == "/api" or path.startswith("/api/"):
            raise HTTPException(status_code=404)
        await super().__call__(scope, receive, send)

    async def get_response(self, path: str, scope: Scope) -> Response:
        if any(part.startswith(".") for part in path.split("/") if part):
            raise HTTPException(status_code=404)
        try:
            response = await super().get_response(path, scope)
        except HTTPException as error:
            if error.status_code != 404 or _LOOKS_LIKE_FILE.search(path):
                raise
            response = await super().get_response("index.html", scope)
            response.headers["Cache-Control"] = "no-cache"
            return response
        response.headers["Cache-Control"] = _IMMUTABLE if path.startswith("assets/") else "no-cache"
        return response


def create_web_app(directory: Path | None) -> WebAppFiles | None:
    if directory is None:
        return None
    if not (directory / "index.html").is_file():
        _log.warning("web_no_compilada", ruta=str(directory))
        return None
    return WebAppFiles(directory)
