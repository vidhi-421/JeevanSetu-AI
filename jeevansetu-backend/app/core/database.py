"""Async SQLAlchemy 2.0 database setup and portable PostgreSQL/PostGIS types."""

from collections.abc import AsyncGenerator
from typing import Any
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse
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


def GeoPoint() -> Any:
    """Portable point column: native PostGIS geography(POINT, 4326) with automatic
    ST_GeogFromText binding on PostgreSQL, and VARCHAR(128) on SQLite.
    """
    return Geography(geometry_type="POINT", srid=4326, spatial_index=False).with_variant(
        String(128), "sqlite"
    )


def make_wkt_point(latitude: float, longitude: float) -> str:
    """Return EWKT string compatible with both PostGIS GEOGRAPHY(POINT, 4326) and SQLite."""
    return f"SRID=4326;POINT({longitude:.8f} {latitude:.8f})"


class Base(DeclarativeBase):
    """Base declarative class for all ORM models."""


def _prepare_database_connection(database_url: str) -> tuple[str, dict[str, Any]]:
    """Normalize libpq sslmode query params for asyncpg and configure Supabase pooler SSL."""
    connect_args: dict[str, Any] = {}
    if database_url.startswith("sqlite"):
        connect_args["check_same_thread"] = False
        connect_args["timeout"] = 30
        return database_url, connect_args

    parsed = urlparse(database_url)
    params = parse_qsl(parsed.query, keep_blank_values=True)
    filtered_params: list[tuple[str, str]] = []
    sslmode: str | None = None
    has_ssl_param = False
    for k, v in params:
        kl = k.lower()
        if kl == "sslmode":
            sslmode = v.lower()
            continue
        if kl == "ssl":
            has_ssl_param = True
        filtered_params.append((k, v))

    host = (parsed.hostname or "").lower()
    is_supabase = host.endswith(".supabase.co") or host.endswith(".supabase.com")
    if not has_ssl_param and (sslmode in ("require", "verify-ca", "verify-full", "prefer") or is_supabase):
        connect_args["ssl"] = "require"
    if is_supabase and parsed.port == 6543:
        # Supavisor transaction pooler does not support prepared statement caching.
        connect_args["statement_cache_size"] = 0

    clean_url = urlunparse(parsed._replace(query=urlencode(filtered_params)))
    return clean_url, connect_args


def _build_engine(database_url: str) -> AsyncEngine:
    clean_url, connect_args = _prepare_database_connection(database_url)
    engine_kwargs: dict[str, Any] = {
        "echo": settings.DEBUG and settings.ENVIRONMENT == "development",
        "future": True,
    }
    if not clean_url.startswith("sqlite"):
        engine_kwargs["pool_pre_ping"] = True
        engine_kwargs["pool_size"] = 5
        engine_kwargs["max_overflow"] = 10

    return create_async_engine(clean_url, connect_args=connect_args, **engine_kwargs)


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
