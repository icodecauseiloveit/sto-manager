from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncEngine


async def is_database_reachable(engine: AsyncEngine) -> bool:
    """Indica si la base responde. Nunca lanza: un fallo es simplemente "no disponible"."""
    try:
        async with engine.connect() as connection:
            await connection.execute(text("select 1"))
    except Exception:
        return False
    return True
