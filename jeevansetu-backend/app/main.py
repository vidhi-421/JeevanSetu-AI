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
