<<<<<<< HEAD
"""Shared Pytest fixtures using an isolated temporary SQLite async database."""

import os
from collections.abc import AsyncGenerator
from pathlib import Path
from typing import Any

# Configure isolated test environment BEFORE importing app modules
os.environ["ENVIRONMENT"] = "test"
os.environ["DEBUG"] = "false"
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["JWT_SECRET_KEY"] = "test-secret-key-at-least-32-characters-long"
os.environ["GEMINI_API_KEY"] = ""
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///:memory:"

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

from app.core.config import settings
from app.core.database import Base, get_db
from app.core.permissions import UserRole
from app.core.security import create_access_token, hash_password
from app.main import app
from app.models.rescue_team import RescueTeam
from app.models.user import User


@pytest_asyncio.fixture(scope="function")
async def db_session(tmp_path: Path) -> AsyncGenerator[AsyncSession, None]:
    """Create a fresh isolated SQLite database file per test function."""
    db_file = tmp_path / "test_jeevansetu.db"
    test_engine = create_async_engine(
        f"sqlite+aiosqlite:///{db_file}",
        connect_args={"check_same_thread": False},
        future=True,
    )
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    session_maker = async_sessionmaker(
        bind=test_engine,
        class_=AsyncSession,
        expire_on_commit=False,
        autoflush=False,
    )

    async def _override_get_db() -> AsyncGenerator[AsyncSession, None]:
        async with session_maker() as s:
            yield s

    app.dependency_overrides[get_db] = _override_get_db
    # Also ensure upload directory uses temp path in tests
    original_upload_dir = settings.UPLOAD_DIR
    settings.UPLOAD_DIR = str(tmp_path / "uploads")

    async with session_maker() as session:
        yield session

    app.dependency_overrides.clear()
    settings.UPLOAD_DIR = original_upload_dir
    await test_engine.dispose()


@pytest_asyncio.fixture
async def client(db_session: AsyncSession) -> AsyncGenerator[AsyncClient, None]:
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://testserver") as ac:
        yield ac


async def create_user_in_db(
    db: AsyncSession,
    email: str,
    full_name: str,
    role: UserRole,
    password: str = "StrongPass@123",
    phone: str = "+91-9876543210",
) -> User:
    user = User(
        full_name=full_name,
        email=email,
        phone=phone,
        password_hash=hash_password(password),
        role=role.value,
        preferred_language="en",
        is_active=True,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


def auth_headers_for(user: User) -> dict[str, str]:
    token, _, _ = create_access_token(subject=user.id, role=user.role)
    return {"Authorization": f"Bearer {token}"}


@pytest_asyncio.fixture
async def admin_user(db_session: AsyncSession) -> User:
    return await create_user_in_db(
        db_session, "admin@example.com", "Test Admin", UserRole.ADMIN
    )


@pytest_asyncio.fixture
async def citizen_user(db_session: AsyncSession) -> User:
    return await create_user_in_db(
        db_session, "citizen1@example.com", "Test Citizen One", UserRole.CITIZEN
    )


@pytest_asyncio.fixture
async def citizen_two(db_session: AsyncSession) -> User:
    return await create_user_in_db(
        db_session, "citizen2@example.com", "Test Citizen Two", UserRole.CITIZEN
    )


@pytest_asyncio.fixture
async def rescue_user(db_session: AsyncSession) -> User:
    return await create_user_in_db(
        db_session, "rescue@example.com", "Test Rescue Leader", UserRole.RESCUE_TEAM
    )


@pytest_asyncio.fixture
async def rescue_team(db_session: AsyncSession, rescue_user: User) -> RescueTeam:
    team = RescueTeam(
        name="Alpha Rescue Boat Unit",
        leader_name=rescue_user.full_name,
        leader_user_id=rescue_user.id,
        contact_phone="+91-9000011111",
        team_size=6,
        availability_status="AVAILABLE",
        current_latitude=13.05,
        current_longitude=80.24,
        base_location="Central Hub",
        equipment=["boat", "life_jackets"],
    )
    db_session.add(team)
    await db_session.commit()
    await db_session.refresh(team)
    return team


@pytest.fixture
def sample_incident_payload() -> dict[str, Any]:
    return {
        "title": "Water entering ground floor house",
        "description": (
            "Water is entering our house. Five people are trapped on the second floor. "
            "One elderly person needs medical assistance."
        ),
        "language": "en",
        "category": "PEOPLE_TRAPPED",
        "latitude": 13.0604,
        "longitude": 80.2496,
        "location_description": "Near Anna Street bridge",
        "run_ai_processing": False,
    }
=======
import asyncio
import os
import tempfile
from pathlib import Path

_db = tempfile.NamedTemporaryFile(suffix=".db", delete=False)
_db_path = Path(_db.name)
_db.close()

os.environ["DATABASE_URL"] = f"sqlite+aiosqlite:///{_db_path}"
os.environ["ENVIRONMENT"] = "test"
os.environ["RATE_LIMIT_ENABLED"] = "false"
os.environ["DEBUG"] = "false"
os.environ["GEMINI_ENABLED"] = "false"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402


@pytest.fixture(scope="session")
def client():
    from app.core.database import engine
    from app.main import app

    try:
        with TestClient(app) as c:
            yield c
    finally:
        asyncio.run(engine.dispose())
        _db_path.unlink(missing_ok=True)


def login(client, email, password):
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}
>>>>>>> 2c62101e3b139eecf475a0716f793db2cec9520f
