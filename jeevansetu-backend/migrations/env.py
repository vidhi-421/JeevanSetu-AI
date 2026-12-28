<<<<<<< HEAD
"""Async Alembic environment configuration supporting PostgreSQL+PostGIS and SQLite."""
=======
"""Async Alembic migration environment for JeevanSetu AI (PostgreSQL + PostGIS / SQLite)."""
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f

import asyncio
from logging.config import fileConfig

from alembic import context
<<<<<<< HEAD
from sqlalchemy import pool
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

from app.core.config import settings
from app.core.database import Base
import app.models  # noqa: F401 — ensure all ORM models are registered on Base.metadata

config = context.config
config.set_main_option("sqlalchemy.url", settings.DATABASE_URL)

=======
from sqlalchemy import pool, text
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import async_engine_from_config

import app.models  # noqa: F401
from app.core.config import settings
from app.core.database import Base, _prepare_database_connection

config = context.config
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


<<<<<<< HEAD
def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode without a DB connection."""
    url = config.get_main_option("sqlalchemy.url")
=======
def _configured_url_and_args() -> tuple[str, dict]:
    raw_url = settings.DATABASE_URL
    return _prepare_database_connection(raw_url)


def run_migrations_offline() -> None:
    """Run migrations in 'offline' mode."""
    url, _ = _configured_url_and_args()
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
<<<<<<< HEAD
        compare_type=True,
=======
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
    )
    with context.begin_transaction():
        context.run_migrations()


def do_run_migrations(connection: Connection) -> None:
<<<<<<< HEAD
    context.configure(
        connection=connection,
        target_metadata=target_metadata,
        compare_type=True,
        render_as_batch=connection.dialect.name == "sqlite",
    )
=======
    if connection.dialect.name == "postgresql":
        connection.execute(text("CREATE EXTENSION IF NOT EXISTS postgis"))
    context.configure(connection=connection, target_metadata=target_metadata)
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
    with context.begin_transaction():
        context.run_migrations()


async def run_async_migrations() -> None:
<<<<<<< HEAD
    connectable = async_engine_from_config(
        config.get_section(config.config_ini_section, {}),
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
=======
    url, connect_args = _configured_url_and_args()
    configuration = config.get_section(config.config_ini_section, {})
    configuration["sqlalchemy.url"] = url
    connectable = async_engine_from_config(
        configuration,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
        connect_args=connect_args,
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
    )
    async with connectable.connect() as connection:
        await connection.run_sync(do_run_migrations)
    await connectable.dispose()


def run_migrations_online() -> None:
<<<<<<< HEAD
    """Run migrations in 'online' mode using an async engine."""
=======
    """Run migrations in 'online' mode."""
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
    asyncio.run(run_async_migrations())


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
<<<<<<< HEAD
=======

>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
