"""Rechaza solicitudes cuyo nombre de servidor (Host) no es uno de los esperados.

Evita ataques de reenlace de DNS y la generación de enlaces con un servidor ajeno.
"""

from collections.abc import Collection

from sto_api.http.asgi import ASGIApp, Receive, Scope, Send, header_value, request_id_of
from sto_api.http.problems import problem_response


def hostname_of(host_header: str) -> str:
    """Quita el puerto, incluyendo el formato [::1]:3000 de IPv6."""
    host = host_header.strip().lower()
    if host.startswith("["):
        return host[1 : host.find("]")] if "]" in host else host
    return host.rsplit(":", 1)[0] if host.count(":") == 1 else host


class HostCheckMiddleware:
    def __init__(self, app: ASGIApp, allowed_hosts: Collection[str]) -> None:
        self.app = app
        self.allowed_hosts = frozenset(host.lower() for host in allowed_hosts)

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        host = header_value(scope, b"host")
        if host is None or hostname_of(host) not in self.allowed_hosts:
            response = problem_response(421, request_id_of(scope))
            await response(scope, receive, send)
            return
        await self.app(scope, receive, send)
