"""Tope de tamaño del cuerpo de la solicitud (docs/PLANIFICACION.md §7.7)."""

from sto_api.http.asgi import ASGIApp, Message, Receive, Scope, Send, header_value, request_id_of
from sto_api.http.problems import problem_response

ONE_MEBIBYTE = 1_048_576


class _BodyTooLargeError(Exception):
    pass


class BodyLimitMiddleware:
    def __init__(self, app: ASGIApp, max_bytes: int = ONE_MEBIBYTE) -> None:
        self.app = app
        self.max_bytes = max_bytes

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        declared = header_value(scope, b"content-length")
        if declared is not None and declared.isdigit() and int(declared) > self.max_bytes:
            await problem_response(413, request_id_of(scope))(scope, receive, send)
            return

        received = 0
        exceeded = False
        started = False
        answered = False
        request_id = request_id_of(scope)

        async def counting_receive() -> Message:
            nonlocal received, exceeded
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_bytes:
                    exceeded = True
                    raise _BodyTooLargeError
            return message

        async def guarded_send(message: Message) -> None:
            nonlocal started, answered
            if exceeded and not started:
                # FastAPI convierte el error de lectura en un 400: aquí se reemplaza por el 413.
                if not answered:
                    answered = True
                    await problem_response(413, request_id)(scope, receive, send)
                return
            if message["type"] == "http.response.start":
                started = True
            await send(message)

        try:
            await self.app(scope, counting_receive, guarded_send)
        except _BodyTooLargeError:
            if started:
                raise
            if not answered:
                await problem_response(413, request_id)(scope, receive, send)
