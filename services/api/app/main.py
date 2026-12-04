from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.routers.auth import router as auth_router
from app.routers.chat import router as chat_router
from app.routers.dashboard import router as dashboard_router
from app.routers.diagrams import router as diagrams_router
from app.routers.documents import router as documents_router
from app.routers.feedback import router as feedback_router
from app.routers.health import router as health_router
from app.routers.me import router as me_router
from app.routers.planner import router as planner_router
from app.routers.quiz import router as quiz_router
from app.routers.recommendations import router as recommendations_router
from app.routers.voice import router as voice_router


def create_app() -> FastAPI:
    """Create and configure the FastAPI application."""
    settings = get_settings()

    application = FastAPI(
        title=settings.APP_NAME,
        version="0.1.0",
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_origin_regex=r"^chrome-extension://.*",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.middleware("http")
    async def add_security_headers(request: Request, call_next: object) -> Response:
        response: Response = await call_next(request)  # type: ignore[operator]
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault(
            "Referrer-Policy", "strict-origin-when-cross-origin"
        )
        return response

    application.include_router(health_router)
    application.include_router(auth_router)
    application.include_router(me_router)
    application.include_router(documents_router)
    application.include_router(chat_router)
    application.include_router(feedback_router)
    application.include_router(dashboard_router)
    application.include_router(recommendations_router)
    application.include_router(diagrams_router)
    application.include_router(planner_router)
    application.include_router(quiz_router)
    application.include_router(voice_router)
    return application


app = create_app()
