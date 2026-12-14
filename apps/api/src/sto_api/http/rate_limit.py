"""Límite general de solicitudes (docs/PLANIFICACION.md §7.7).

Hasta F1 no hay sesiones, así que se cuenta por IP con un tope alto: muchos usuarios de una
misma planta pueden salir a internet por una sola IP corporativa. En F1 la clave pasa a ser la
sesión (300 por minuto) y el inicio de sesión tendrá además límites propios por cuenta.

Los contadores viven en la memoria del proceso: sirven mientras la API corra con un solo proceso
(ADR 0011). Con varios procesos habrá que moverlos a PostgreSQL o a Redis.
"""

import math
import time
from collections.abc import Callable
from dataclasses import dataclass

from sto_api.http.asgi import ASGIApp, Receive, Scope, Send, request_id_of
from sto_api.http.problems import problem_response

MAX_TRACKED_KEYS = 100_000


@dataclass(frozen=True)
class RateLimitSettings:
    max_requests: int
    window_seconds: float


DEFAULT_RATE_LIMIT = RateLimitSettings(max_requests=1_000, window_seconds=60.0)


class RateLimitMiddleware:
    def __init__(
        self,
        app: ASGIApp,
        settings: RateLimitSettings = DEFAULT_RATE_LIMIT,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.app = app
        self.settings = settings
        self.clock = clock
        self._windows: dict[str, tuple[float, int]] = {}

    def _hit(self, key: str) -> float | None:
        """Cuenta la solicitud. Devuelve los segundos de espera si se superó el límite."""
        now = self.clock()
        window_start, count = self._windows.get(key, (now, 0))
        if now - window_start >= self.settings.window_seconds:
            window_start, count = now, 0
        count += 1
        self._windows[key] = (window_start, count)
        if len(self._windows) > MAX_TRACKED_KEYS:
            self._purge(now)
        if count > self.settings.max_requests:
            return window_start + self.settings.window_seconds - now
        return None

    def _purge(self, now: float) -> None:
        expired = [
            key
            for key, (start, _) in self._windows.items()
            if now - start >= self.settings.window_seconds
        ]
        for key in expired:
            del self._windows[key]

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        # Con uvicorn y forwarded_allow_ips limitado al proxy local, "client" ya es la IP real.
        client = scope.get("client")
        key = client[0] if client else "desconocido"
        wait = self._hit(key)
        if wait is not None:
            retry_after = str(max(1, math.ceil(wait)))
            await problem_response(429, request_id_of(scope), headers={"Retry-After": retry_after})(
                scope, receive, send
            )
            return
        await self.app(scope, receive, send)
