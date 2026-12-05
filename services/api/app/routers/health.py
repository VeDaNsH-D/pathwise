from fastapi import APIRouter

router = APIRouter(tags=["health"])


@router.get("/")
async def root() -> dict[str, str]:
    """Root API info endpoint."""
    return {
        "service": "Pathwise API",
        "status": "ok",
        "health": "/healthz",
        "docs": "/docs",
    }


@router.get("/healthz")
async def healthz() -> dict[str, str]:
    """Liveness probe endpoint."""
    return {"status": "ok"}
