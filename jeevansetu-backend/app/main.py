<<<<<<< HEAD
"""JeevanSetu AI Backend — FastAPI application entrypoint."""

import logging
from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from uuid import UUID

from fastapi import Depends, FastAPI, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.v1.api import api_router
from app.core.config import settings
from app.core.database import check_database_health, get_db, init_db_models
from app.core.exceptions import UnauthorizedException, register_exception_handlers
from app.core.permissions import UserRole
from app.core.security import decode_token
from app.middleware.logging import RequestLoggingMiddleware
from app.middleware.request_id import RequestIDMiddleware
from app.models.user import User
from app.websocket.manager import ws_manager

logging.basicConfig(
    level=logging.DEBUG if settings.DEBUG else logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger("jeevansetu.app")


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncGenerator[None, None]:
    """Startup & shutdown lifecycle hook."""
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    if settings.is_sqlite and settings.ENVIRONMENT in {"development", "test"}:
        await init_db_models()
    logger.info(
        "Starting %s v%s (env=%s, gemini_configured=%s)",
        settings.APP_NAME,
        settings.APP_VERSION,
        settings.ENVIRONMENT,
        settings.is_gemini_configured,
    )
    yield
    logger.info("Shutting down %s", settings.APP_NAME)


def create_app() -> FastAPI:
    app = FastAPI(
        title=settings.APP_NAME,
        version=settings.APP_VERSION,
        description=(
            "AI-Powered Flood Intelligence and Rescue Coordination Platform Backend. "
            "Operates strictly as a human-supervised decision-support system."
        ),
        openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
        docs_url="/docs",
        redoc_url="/redoc",
        lifespan=lifespan,
    )

    # Middleware (outermost first)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(RequestLoggingMiddleware)
    app.add_middleware(RequestIDMiddleware)

    # Exception handlers
    register_exception_handlers(app)

    # REST API v1
    app.include_router(api_router, prefix=settings.API_V1_PREFIX)

    @app.get("/", tags=["Health"], summary="API root metadata")
    async def root() -> dict[str, object]:
        return {
            "name": settings.APP_NAME,
            "version": settings.APP_VERSION,
            "environment": settings.ENVIRONMENT,
            "docs_url": "/docs",
            "api_v1_prefix": settings.API_V1_PREFIX,
            "websocket_url": "/ws",
            "human_supervised": True,
        }

    @app.get("/health", tags=["Health"], summary="Service and database health check")
    async def health() -> dict[str, object]:
        db_status = await check_database_health()
        overall = "healthy" if db_status.get("status") == "healthy" else "degraded"
        return {
            "status": overall,
            "environment": settings.ENVIRONMENT,
            "version": settings.APP_VERSION,
            "database": db_status,
            "gemini_configured": settings.is_gemini_configured,
            "active_websocket_connections": ws_manager.active_count,
        }

    @app.websocket("/ws")
    async def websocket_endpoint(
        websocket: WebSocket,
        token: str | None = Query(default=None),
        db: AsyncSession = Depends(get_db),
    ) -> None:
        """Authenticated real-time event stream. Connect via ws(s)://<host>/ws?token=<JWT>."""
        if not token:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Missing token")
            return

        try:
            payload = decode_token(token, expected_type="access")
            user_id = UUID(payload["sub"])
        except (UnauthorizedException, ValueError, KeyError):
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Invalid token")
            return

        user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if user is None or not user.is_active:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION, reason="Inactive user")
            return
        user_role = UserRole(user.role)

        await ws_manager.connect(websocket, user_id=user.id, role=user_role)
        try:
            await websocket.send_json(
                {
                    "event": "CONNECTED",
                    "data": {"user_id": str(user.id), "role": user_role.value},
                }
            )
            while True:
                msg = await websocket.receive_text()
                if msg.strip().lower() == "ping":
                    await websocket.send_json({"event": "PONG", "data": {}})
        except WebSocketDisconnect:
            ws_manager.disconnect(websocket)
        except Exception:
            ws_manager.disconnect(websocket)

    return app


app = create_app()
=======
"""JeevanSetu AI FastAPI application entrypoint."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from typing import Any

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401  (register ORM metadata)
from app.api.routes import analytics, assistant, auth, incidents, operations, users
from app.core.config import settings
from app.core.database import async_session_factory, check_database_health, init_db_models
from app.core.exceptions import register_exception_handlers
from app.middleware.logging import RequestLoggingMiddleware
from app.middleware.request_id import RequestIDMiddleware
from app.seed import seed_demo

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    # SQLite / dev: create tables directly. Production Postgres should use Alembic migrations.
    if settings.is_sqlite or settings.ENVIRONMENT in ("development", "test"):
        await init_db_models()
        async with async_session_factory() as session:
            await seed_demo(session)
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    lifespan=lifespan,
    docs_url=f"{settings.API_V1_PREFIX}/docs",
    openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
)
app.add_middleware(RequestLoggingMiddleware)
app.add_middleware(RequestIDMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
register_exception_handlers(app)

api = APIRouter(prefix=settings.API_V1_PREFIX)
for module_router in (
    auth.router,
    users.router,
    incidents.router,
    incidents.duplicates_router,
    operations.teams,
    operations.assignments,
    operations.resources,
    operations.shelters,
    operations.notifications,
    assistant.router,
    analytics.router,
):
    api.include_router(module_router)


@api.get("/health", tags=["health"])
async def health() -> dict[str, Any]:
    db = await check_database_health()
    return {
        "status": "ok" if db["status"] == "healthy" else "degraded",
        "environment": settings.ENVIRONMENT,
        "database": db,
        "demo_mode": settings.ENVIRONMENT == "development",
    }


app.include_router(api)
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
