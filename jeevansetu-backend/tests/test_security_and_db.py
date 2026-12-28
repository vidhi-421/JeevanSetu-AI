"""Phase 7, 8 & 9: Security, RBAC, input validation, DB rollback, concurrency, duplicate detection,
and DB-unavailability degradation tests (100% offline, mocked Gemini, synthetic data)."""

import asyncio
import statistics
import time
from datetime import UTC, datetime, timedelta
from typing import Any

import jwt
import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine

from app.core.config import settings
from app.core.database import Base, check_database_health
from app.main import app
from app.models import Incident, PotentialDuplicate, User
from app.seed import DEMO_PASSWORD
from app.services import assistant as assistant_service
from tests.conftest import login


def test_jwt_validation_and_expiration(client) -> None:
    assert client.get("/api/v1/incidents").status_code == 401
    assert client.get("/api/v1/incidents", headers={"Authorization": "Bearer not-a-jwt"}).status_code == 401
    expired = jwt.encode(
        {
            "sub": "00000000-0000-0000-0000-000000000001",
            "type": "access",
            "role": "CITIZEN",
            "exp": datetime.now(UTC) - timedelta(minutes=5),
        },
        settings.JWT_SECRET_KEY,
        algorithm=settings.JWT_ALGORITHM,
    )
    assert client.get("/api/v1/incidents", headers={"Authorization": f"Bearer {expired}"}).status_code == 401


def test_rbac_enforcement_matrix(client) -> None:
    citizen = login(client, "citizen.demo@example.com", DEMO_PASSWORD)
    rescue = login(client, "rescue.demo@example.com", DEMO_PASSWORD)
    admin = login(client, "admin.demo@example.com", settings.SEED_DEMO_ADMIN_PASSWORD)

    assert client.get("/api/v1/audit-logs", headers=citizen).status_code == 403
    assert client.get("/api/v1/audit-logs", headers=rescue).status_code == 403
    assert client.get("/api/v1/audit-logs", headers=admin).status_code == 200

    assert client.get("/api/v1/analytics/overview", headers=citizen).status_code == 403
    assert client.get("/api/v1/analytics/overview", headers=rescue).status_code == 403
    assert client.get("/api/v1/analytics/overview", headers=admin).status_code == 200

    assert client.get("/api/v1/duplicates", headers=citizen).status_code == 403
    assert client.get("/api/v1/teams", headers=citizen).status_code == 403


def test_input_validation_and_oversized_messages(client) -> None:
    assert client.post("/api/v1/assistant/chat", json={"message": ""}).status_code == 422
    assert client.post("/api/v1/assistant/chat", json={"message": "x" * 2001}).status_code == 422
    assert client.post("/api/v1/assistant/chat", json={"message": "hi", "channel": "sms"}).status_code == 422

    citizen = login(client, "citizen.demo@example.com", DEMO_PASSWORD)
    bad_lat = client.post(
        "/api/v1/incidents",
        json={"title": "Bad lat", "description": "Testing out-of-range latitude.", "latitude": 99.0, "longitude": 73.1},
        headers=citizen,
    )
    assert bad_lat.status_code == 422
    bad_lang = client.post(
        "/api/v1/incidents",
        json={"title": "Bad lang", "description": "Testing unsupported lang code.", "language": "zz-invalid", "latitude": 22.3, "longitude": 73.1},
        headers=citizen,
    )
    assert bad_lang.status_code == 422


def test_xss_sqli_emoji_and_special_chars_handled_safely(client) -> None:
    payload = "<script>alert('xss')</script> ' OR 1=1; -- 🌊🚨🆘 नमस्ते ગુજરાતી"
    r = client.post("/api/v1/assistant/chat", json={"message": payload, "language": "en"})
    assert r.status_code == 200
    cid = r.json()["conversation_id"]
    conv = client.get(f"/api/v1/assistant/conversations/{cid}")
    assert conv.status_code == 200
    assert conv.json()["messages"][0]["content"] == payload


def test_duplicate_detection_never_auto_merges(client) -> None:
    citizen = login(client, "citizen.demo@example.com", DEMO_PASSWORD)
    admin = login(client, "admin.demo@example.com", settings.SEED_DEMO_ADMIN_PASSWORD)
    p1 = {
        "title": "Floodwater Akota Lane A",
        "description": "Deep floodwater entered Akota Lane A house, five people waiting on rooftop for boat.",
        "language": "en",
        "category": "PEOPLE_TRAPPED",
        "people_trapped": 5,
        "latitude": 22.2995,
        "longitude": 73.1695,
    }
    p2 = {
        "title": "Akota Lane A rooftop floodwater",
        "description": "Deep floodwater entered Akota Lane A house, five people waiting on rooftop for boat rescue.",
        "language": "en",
        "category": "PEOPLE_TRAPPED",
        "people_trapped": 5,
        "latitude": 22.2996,
        "longitude": 73.1696,
    }
    r1 = client.post("/api/v1/incidents", json=p1, headers={**citizen, "Idempotency-Key": "dup-test-1"})
    r2 = client.post("/api/v1/incidents", json=p2, headers={**citizen, "Idempotency-Key": "dup-test-2"})
    assert r1.status_code == 201 and r2.status_code == 201
    assert r1.json()["id"] != r2.json()["id"]
    assert r1.json()["status"] == "REPORTED"
    assert r2.json()["status"] == "REPORTED"  # NEVER auto-merged

    dups = client.get("/api/v1/duplicates", headers=admin)
    assert dups.status_code == 200
    assert any(d["incident_id"] == r2.json()["id"] and d["candidate_incident_id"] == r1.json()["id"] for d in dups.json())


def test_database_transaction_rollback() -> None:
    async def _run() -> None:
        eng = create_async_engine("sqlite+aiosqlite:///:memory:")
        async with eng.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
        maker = async_sessionmaker(bind=eng, expire_on_commit=False)
        try:
            async with maker() as s:
                s.add(User(full_name="Rollback User", email="rb@example.com", password_hash="x", role="CITIZEN"))
                await s.flush()
                await s.rollback()
            async with maker() as s:
                cnt = await s.scalar(select(func.count()).select_from(User))
                assert cnt == 0
        finally:
            await eng.dispose()

    asyncio.run(_run())


def test_database_unavailability_health_degraded() -> None:
    from app.core import database

    orig = database.engine
    bad = create_async_engine("sqlite+aiosqlite:///Z:/nonexistent_dir_xyz/nope.db")
    database.engine = bad
    try:
        res = asyncio.run(check_database_health())
        assert res["status"] == "unhealthy"
    finally:
        database.engine = orig
        asyncio.run(bad.dispose())


@pytest.mark.parametrize("concurrency", [10, 25, 50])
def test_concurrent_chatbot_load_mocked_gemini(client, monkeypatch: pytest.MonkeyPatch, concurrency: int) -> None:
    monkeypatch.setattr(settings, "GEMINI_ENABLED", True)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "mock-load-key")

    class _FastResp:
        status_code = 200

        def raise_for_status(self) -> None:
            return None

        def json(self) -> dict[str, Any]:
            return {
                "candidates": [{
                    "content": {
                        "parts": [{
                            "text": '{"reply":"Move to higher ground and call 112.","detected_language":"en",'
                                    '"detected_script":"roman","needs_clarification":false,"intent":"report",'
                                    '"extracted":{"category":"RESIDENTIAL_FLOODING","people_affected":null,'
                                    '"people_trapped":null,"injuries_reported":null,"medical_assistance_required":null,'
                                    '"vulnerable_groups":[],"urgency_level":"MEDIUM","urgency_indicators":[],'
                                    '"required_resources":[],"location_hint":null,"latitude":null,"longitude":null,'
                                    '"missing_information":["exact location"]}}'
                        }]
                    }
                }]
            }

    class _FastClient:
        def __init__(self, timeout: float) -> None:
            pass

        async def __aenter__(self) -> "_FastClient":
            return self

        async def __aexit__(self, *args: Any) -> None:
            return None

        async def post(self, *args: Any, **kwargs: Any) -> _FastResp:
            await asyncio.sleep(0.01)
            return _FastResp()

    monkeypatch.setattr(assistant_service.httpx, "AsyncClient", _FastClient)

    async def _run() -> tuple[list[float], int, int, float]:
        import tracemalloc
        from app.core.database import engine

        await engine.dispose()
        tracemalloc.start()
        try:
            transport = ASGITransport(app=app)
            async with AsyncClient(transport=transport, base_url="http://test") as ac:
                async def one(i: int) -> tuple[float, int, str]:
                    t0 = time.perf_counter()
                    r = await ac.post("/api/v1/assistant/chat", json={"message": f"Flood help user {i}", "language": "en"})
                    dt = (time.perf_counter() - t0) * 1000
                    cid = r.json().get("conversation_id", "") if r.status_code == 200 else ""
                    return dt, r.status_code, cid

                out = await asyncio.gather(*(one(i) for i in range(concurrency)))
            _, peak_bytes = tracemalloc.get_traced_memory()
        finally:
            tracemalloc.stop()
            await engine.dispose()
        latencies = sorted(x[0] for x in out)
        errors = sum(1 for x in out if x[1] != 200)
        unique_convs = len({x[2] for x in out if x[2]})
        return latencies, errors, unique_convs, round(peak_bytes / (1024 * 1024), 2)

    latencies, errors, unique_convs, peak_mb = asyncio.run(_run())
    avg_ms = round(statistics.mean(latencies), 2)
    p95_idx = min(len(latencies) - 1, int(len(latencies) * 0.95))
    p95_ms = round(latencies[p95_idx], 2)
    print(f"LOAD_{concurrency}: avg_ms={avg_ms} p95_ms={p95_ms} errors={errors} unique_convs={unique_convs} peak_tracemalloc_mb={peak_mb}")
    assert errors == 0
    assert unique_convs == concurrency
