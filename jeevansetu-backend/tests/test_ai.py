"""Tests for mocked Gemini AI extraction, translation, safety assistant, and outage fallback."""

from typing import Any
from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient

from app.core.exceptions import AIServiceException
from app.models.user import User
from tests.conftest import auth_headers_for

MOCK_EXTRACTION_JSON = {
    "incident_type": "people_trapped",
    "people_affected": 5,
    "people_trapped": 5,
    "injuries_reported": None,
    "medical_assistance_required": True,
    "vulnerable_groups": ["elderly"],
    "situation_summary": "Five people are trapped on the second floor due to rising floodwater.",
    "missing_information": ["injuries_reported"],
    "confidence": 0.91,
}


@pytest.mark.asyncio
async def test_ai_extract_validates_gemini_output(
    client: AsyncClient, citizen_user: User
) -> None:
    with patch(
        "app.services.extraction_service.gemini_service.generate_json",
        new=AsyncMock(return_value=MOCK_EXTRACTION_JSON),
    ):
        resp = await client.post(
            "/api/v1/ai/extract",
            json={
                "description": (
                    "Water is entering our house. Five people are trapped on the second floor. "
                    "One elderly person needs medical assistance."
                ),
                "language": "en",
            },
            headers=auth_headers_for(citizen_user),
        )
    assert resp.status_code == 200
    body = resp.json()
    assert body["ai_generated"] is True
    assert body["provider"] == "google_gemini"
    ext = body["extraction"]
    assert ext["people_trapped"] == 5
    assert ext["injuries_reported"] is None
    assert ext["medical_assistance_required"] is True
    assert "elderly" in ext["vulnerable_groups"]


@pytest.mark.asyncio
async def test_ai_failure_fallback_preserves_incident_report(
    client: AsyncClient,
    citizen_user: User,
    sample_incident_payload: dict[str, Any],
) -> None:
    payload = {**sample_incident_payload, "run_ai_processing": True}
    with patch(
        "app.services.extraction_service.gemini_service.generate_json",
        new=AsyncMock(side_effect=AIServiceException("Gemini timeout", code="GEMINI_TIMEOUT")),
    ):
        resp = await client.post(
            "/api/v1/incidents",
            json=payload,
            headers=auth_headers_for(citizen_user),
        )
    assert resp.status_code == 201
    inc = resp.json()
    # Report MUST be preserved and routed to manual human review!
    assert inc["original_description"] == payload["description"]
    assert inc["ai_processing_status"] == "FAILED"
    assert inc["status"] == "REVIEW_REQUIRED"
    assert inc["recommended_priority"] is not None


@pytest.mark.asyncio
async def test_incident_ai_processing_populates_structured_fields(
    client: AsyncClient,
    citizen_user: User,
    admin_user: User,
    sample_incident_payload: dict[str, Any],
) -> None:
    created = await client.post(
        "/api/v1/incidents",
        json=sample_incident_payload,
        headers=auth_headers_for(citizen_user),
    )
    inc_id = created.json()["id"]

    with (
        patch(
            "app.services.extraction_service.gemini_service.generate_json",
            new=AsyncMock(return_value=MOCK_EXTRACTION_JSON),
        ),
        patch(
            "app.services.extraction_service.gemini_service.generate_text",
            new=AsyncMock(return_value="Reported (unverified): 5 trapped on 2nd floor; elderly needs medical aid."),
        ),
    ):
        proc = await client.post(
            f"/api/v1/ai/process-incident/{inc_id}",
            headers=auth_headers_for(admin_user),
        )
    assert proc.status_code == 200
    data = proc.json()
    assert data["ai_processing_status"] == "COMPLETED"
    assert data["extraction"]["people_trapped"] == 5
    assert data["recommended_priority"] in {"HIGH", "CRITICAL"}


@pytest.mark.asyncio
async def test_safety_assistant_refuses_to_fabricate_routes_or_shelters(
    client: AsyncClient,
) -> None:
    resp = await client.post(
        "/api/v1/ai/safety-assistant",
        json={"question": "Which evacuation route is open and is the nearest shelter available?"},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["unavailable_information_notice"] is not None
    assert "not stored in this knowledge base" in body["unavailable_information_notice"].lower()

    kb_resp = await client.post(
        "/api/v1/ai/safety-assistant",
        json={"question": "Should I touch electrical switches when standing in flood water?"},
    )
    assert kb_resp.status_code == 200
    assert kb_resp.json()["grounded_in_kb"] is True
    assert len(kb_resp.json()["sources"]) >= 1
    assert any(s["id"] == "kb-electrical-safety" for s in kb_resp.json()["sources"])


@pytest.mark.asyncio
async def test_translation_endpoint_preserves_original_text(
    client: AsyncClient, citizen_user: User
) -> None:
    with patch(
        "app.services.translation_service.gemini_service.generate_text",
        new=AsyncMock(return_value="Water is rising in our house and two people are trapped."),
    ):
        resp = await client.post(
            "/api/v1/ai/translate",
            json={
                "text": "हमारे घर में पानी भर रहा है और दो लोग फंसे हुए हैं।",
                "source_language": "hi",
                "target_language": "en",
            },
            headers=auth_headers_for(citizen_user),
        )
    assert resp.status_code == 200
    body = resp.json()
    assert body["original_text"] == "हमारे घर में पानी भर रहा है और दो लोग फंसे हुए हैं।"
    assert "trapped" in body["translated_text"].lower()
