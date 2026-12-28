"""Offline tests for GeminiAssistantProvider, fallback behavior, history persistence, and reporting."""

import logging
from typing import Any

import httpx
import pytest

from app.core.config import settings
from app.seed import DEMO_PASSWORD
from app.services import assistant as assistant_service
from tests.conftest import login


class _FakeResponse:
    def __init__(self, status_code: int, payload: dict[str, Any]) -> None:
        self.status_code = status_code
        self._payload = payload
        self.request = httpx.Request("POST", "https://example.invalid/generateContent")

    def raise_for_status(self) -> None:
        if self.status_code >= 400:
            raise httpx.HTTPStatusError("mock error", request=self.request, response=self)

    def json(self) -> dict[str, Any]:
        return self._payload


def _enable_gemini(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "GEMINI_ENABLED", True)
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-secret-key-not-real")
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-3.5-flash-lite")


def _patch_async_client(monkeypatch: pytest.MonkeyPatch, behavior: Any) -> list[dict[str, Any]]:
    calls: list[dict[str, Any]] = []

    class _FakeAsyncClient:
        def __init__(self, timeout: float) -> None:
            self.timeout = timeout

        async def __aenter__(self) -> "_FakeAsyncClient":
            return self

        async def __aexit__(self, *args: Any) -> None:
            return None

        async def post(self, url: str, headers: dict[str, str], json: dict[str, Any]) -> _FakeResponse:
            calls.append({"url": url, "headers": headers, "json": json, "timeout": self.timeout})
            return await behavior() if callable(behavior) else behavior

    monkeypatch.setattr(assistant_service.httpx, "AsyncClient", _FakeAsyncClient)
    return calls


def test_capabilities_reflect_gemini_config(client, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "GEMINI_ENABLED", False)
    off = client.get("/api/v1/assistant/capabilities").json()
    assert off["llm"] == {"provider": "demo-deterministic", "connected": False, "languages_total": 38}
    assert off["telephony"] == {"provider": None, "connected": False}

    _enable_gemini(monkeypatch)
    on = client.get("/api/v1/assistant/capabilities").json()
    assert on["llm"] == {"provider": "gemini-3.5-flash-lite", "connected": True, "languages_total": 38}


def test_gemini_provider_success_uses_header_and_persists_history(
    client, monkeypatch: pytest.MonkeyPatch
) -> None:
    _enable_gemini(monkeypatch)
    resp = _FakeResponse(
        200,
        {"candidates": [{"content": {"parts": [{"text": "Move to the highest floor and call 112."}]}}]},
    )
    calls = _patch_async_client(monkeypatch, resp)

    citizen = login(client, "citizen.demo@example.com", DEMO_PASSWORD)
    r1 = client.post(
        "/api/v1/assistant/chat",
        json={"message": "Water is rising in my house, help!", "language": "en", "channel": "text"},
        headers=citizen,
    )
    assert r1.status_code == 200
    body1 = r1.json()
    assert body1["is_demo"] is False
    assert body1["provider"] == "gemini-3.5-flash-lite"
    assert body1["suggested_action"] == "prepare_report"
    assert "112" in body1["reply"]
    assert "test-secret-key-not-real" not in calls[0]["url"]
    assert calls[0]["headers"]["x-goog-api-key"] == "test-secret-key-not-real"

    # Follow-up on voice channel shares the same conversation thread
    r2 = client.post(
        "/api/v1/assistant/chat",
        json={
            "message": "मेरे साथ दो बुज़ुर्ग हैं।",
            "language": "hi",
            "channel": "voice",
            "conversation_id": body1["conversation_id"],
        },
        headers=citizen,
    )
    assert r2.status_code == 200
    assert r2.json()["conversation_id"] == body1["conversation_id"]
    assert len(calls[1]["json"]["contents"]) == 3  # prior user + model + current user

    conv = client.get(f"/api/v1/assistant/conversations/{body1['conversation_id']}", headers=citizen)
    assert conv.status_code == 200
    msgs = conv.json()["messages"]
    assert len(msgs) == 4
    assert [m["channel"] for m in msgs] == ["text", "text", "voice", "voice"]
    assert [m["role"] for m in msgs] == ["user", "assistant", "user", "assistant"]

    # Another user cannot read someone else's conversation
    rescue = login(client, "rescue.demo@example.com", DEMO_PASSWORD)
    denied = client.get(f"/api/v1/assistant/conversations/{body1['conversation_id']}", headers=rescue)
    assert denied.status_code == 403


def test_gemini_timeout_falls_back_to_demo(
    client, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    _enable_gemini(monkeypatch)

    async def _timeout() -> _FakeResponse:
        raise httpx.TimeoutException("timed out")

    _patch_async_client(monkeypatch, _timeout)
    with caplog.at_level(logging.WARNING, logger=assistant_service.logger.name):
        r = client.post("/api/v1/assistant/chat", json={"message": "Need help, water inside house", "language": "en"})
    body = r.json()
    assert r.status_code == 200
    assert body["is_demo"] is True
    assert body["provider"] == "demo-deterministic"
    assert body["suggested_action"] == "prepare_report"
    assert "timed out" in caplog.text.lower()
    assert "test-secret-key-not-real" not in caplog.text


def test_gemini_rate_limit_429_falls_back_to_demo(
    client, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    _enable_gemini(monkeypatch)
    _patch_async_client(monkeypatch, _FakeResponse(429, {"error": {"message": "Quota exceeded"}}))
    with caplog.at_level(logging.WARNING, logger=assistant_service.logger.name):
        r = client.post("/api/v1/assistant/chat", json={"message": "मुझे मदद चाहिए", "language": "hi"})
    body = r.json()
    assert r.status_code == 200
    assert body["is_demo"] is True
    assert body["provider"] == "demo-deterministic"
    assert "429" in caplog.text
    assert "test-secret-key-not-real" not in caplog.text


def test_gemini_http_500_empty_and_redacted_exception_fallback(
    client, monkeypatch: pytest.MonkeyPatch, caplog: pytest.LogCaptureFixture
) -> None:
    _enable_gemini(monkeypatch)

    _patch_async_client(monkeypatch, _FakeResponse(500, {}))
    r500 = client.post("/api/v1/assistant/chat", json={"message": "Where is a shelter?", "language": "en"}).json()
    assert r500["is_demo"] is True and r500["suggested_action"] == "open_shelters"

    _patch_async_client(monkeypatch, _FakeResponse(200, {"candidates": [{"content": {"parts": []}}]}))
    rempty = client.post("/api/v1/assistant/chat", json={"message": "Where is a shelter?", "language": "en"}).json()
    assert rempty["is_demo"] is True

    async def _boom() -> _FakeResponse:
        raise RuntimeError("boom with test-secret-key-not-real leaked")

    _patch_async_client(monkeypatch, _boom)
    with caplog.at_level(logging.WARNING, logger=assistant_service.logger.name):
        rboom = client.post("/api/v1/assistant/chat", json={"message": "Need help", "language": "en"}).json()
    assert rboom["is_demo"] is True
    assert "test-secret-key-not-real" not in caplog.text
    assert "<REDACTED>" in caplog.text


def test_structured_emergency_report_persistence_from_chat(client) -> None:
    citizen = login(client, "citizen.demo@example.com", DEMO_PASSWORD)
    chat = client.post(
        "/api/v1/assistant/chat",
        json={"message": "Six people trapped on roof, need rescue help", "language": "en", "channel": "text"},
        headers=citizen,
    ).json()
    assert chat["suggested_action"] == "prepare_report"

    # Simulated citizen review & confirmation step before submission
    inc = client.post(
        "/api/v1/incidents",
        json={
            "title": "People Trapped reported via assistant",
            "description": "Six people trapped on roof, need rescue help",
            "language": "en",
            "category": "PEOPLE_TRAPPED",
            "people_trapped": 6,
            "vulnerable_groups": ["elderly"],
            "latitude": 22.3012,
            "longitude": 73.1715,
            "location_description": "Akota rooftop",
        },
        headers={**citizen, "Idempotency-Key": "chat-report-test-001"},
    )
    assert inc.status_code == 201
    created = inc.json()
    fetched = client.get(f"/api/v1/incidents/{created['id']}", headers=citizen)
    assert fetched.status_code == 200
    assert fetched.json()["people_trapped"] == 6
    assert fetched.json()["recommended_priority"] in ("CRITICAL", "HIGH")

