from http import HTTPStatus

from fastapi import Request
from fastapi.responses import JSONResponse

from sto_api.http.authorization import PUBLIC, secure_router

router = secure_router()


@router.api_route(
    "/api/health", methods=["GET", "HEAD"], dependencies=[PUBLIC], include_in_schema=False
)
async def health(request: Request) -> JSONResponse:
    """Estado del servicio para el monitoreo. Pública a propósito: no revela datos ni versiones."""
    database_up = await request.app.state.is_database_reachable()
    return JSONResponse(
        {
            "status": "ok" if database_up else "degradado",
            "checks": {"database": "up" if database_up else "down"},
        },
        status_code=HTTPStatus.OK if database_up else HTTPStatus.SERVICE_UNAVAILABLE,
    )
