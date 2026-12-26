"""Async SQLAlchemy 2.0 database setup and portable PostgreSQL/PostGIS types."""

from collections.abc import AsyncGenerator
from typing import Any
from uuid import UUID

from geoalchemy2 import Geography
from sqlalchemy import CHAR, JSON, String, TypeDecorator, func, text
from sqlalchemy.dialects.postgresql import JSONB as PG_JSONB
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings


class GUID(TypeDecorator[UUID]):
    """Platform-independent UUID type: native PostgreSQL UUID, CHAR(36) on SQLite."""

    impl = CHAR
    cache_ok = True

    def load_dialect_impl(self, dialect: Any) -> Any:
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_UUID(as_uuid=True))
        return dialect.type_descriptor(CHAR(36))

    def process_bind_param(self, value: Any, dialect: Any) -> Any:
        if value is None:
            return value
        if dialect.name == "postgresql":
            return value if isinstance(value, UUID) else UUID(str(value))
        return str(value)

    def process_result_value(self, value: Any, dialect: Any) -> UUID | None:
        if value is None:
            return value
        return value if isinstance(value, UUID) else UUID(str(value))


class PortableJSON(TypeDecorator[Any]):
    """Platform-independent JSON type: native JSONB on PostgreSQL, JSON on SQLite."""

    impl = JSON
    cache_ok = True

    def load_dialect_impl(self, dialect: Any) -> Any:
        if dialect.name == "postgresql":
            return dialect.type_descriptor(PG_JSONB(astext_type=None))
        return dialect.type_descriptor(JSON())


class GeoPoint(TypeDecorator[str]):
    """Portable point column storing PostGIS GEOGRAPHY(POINT, 4326) on PostgreSQL
    and EWKT text on SQLite (spatial queries fall back to indexed lat/lon Haversine).
    """

    impl = String
    cache_ok = True

    def load_dialect_impl(self, dialect: Any) -> Any:
        if dialect.name == "postgresql":
            return dialect.type_descriptor(
                Geography(geometry_type="POINT", srid=4326, spatial_index=False)
            )
        return dialect.type_descriptor(String(128))

    def bind_expression(self, bindvalue: Any) -> Any:
        return bindvalue

    def process_bind_param(self, value: Any, dialect: Any) -> Any:
        if value is None:
            return None
        return str(value)


def make_wkt_point(latitude: float, longitude: float) -> str:
    """Return EWKT string compatible with both PostGIS GEOGRAPHY(POINT, 4326) and SQLite."""
    return f"SRID=4326;POINT({longitude:.8f} {latitude:.8f})"


class Base(DeclarativeBase):
    """Base declarative class for all ORM models."""


def _build_engine(database_url: str) -> AsyncEngine:
    connect_args: dict[str, Any] = {}
    engine_kwargs: dict[str, Any] = {
        "echo": settings.DEBUG and settings.ENVIRONMENT == "development",
        "future": True,
    }
    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
    else:
        engine_kwargs["pool_pre_ping"] = True
        engine_kwargs["pool_size"] = 10
        engine_kwargs["max_overflow"] = 20

    return create_async_engine(database_url, connect_args=connect_args, **engine_kwargs)


engine: AsyncEngine = _build_engine(settings.DATABASE_URL)

async_session_factory: async_sessionmaker[AsyncSession] = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    """Yield an async database session for FastAPI dependency injection."""
    async with async_session_factory() as session:
        try:
            yield session
        except Exception:
            await session.rollback()
            raise


async def check_database_health() -> dict[str, Any]:
    """Verify database connectivity and PostGIS availability (when on PostgreSQL)."""
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
            info: dict[str, Any] = {"status": "healthy", "dialect": conn.dialect.name}
            if conn.dialect.name == "postgresql":
                try:
                    res = await conn.execute(text("SELECT PostGIS_Version()"))
                    info["postgis_version"] = res.scalar_one_or_none()
                except Exception:
                    info["postgis_version"] = None
            return info
    except Exception as exc:
        return {"status": "unhealthy", "error": str(exc)}


async def init_db_models() -> None:
    """Create tables directly (used for local SQLite dev or tests, not prod Postgres)."""
    async with engine.begin() as conn:
        if conn.dialect.name == "postgresql":
            await conn.execute(text("CREATE EXTENSION IF NOT EXISTS postgis"))
        await conn.run_sync(Base.metadata.create_all)


# Re-export commonly used helpers for convenience
__all__ = [
    "Base",
    "GUID",
    "PortableJSON",
    "GeoPoint",
    "make_wkt_point",
    "engine",
    "async_session_factory",
    "get_db",
    "check_database_health",
    "init_db_models",
    "func",
]
