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
