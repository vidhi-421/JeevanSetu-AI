"""Tests for potential duplicate detection and human-only review (never auto-merged)."""

import pytest
from httpx import AsyncClient

from app.models.user import User
from tests.conftest import auth_headers_for


@pytest.mark.asyncio
async def test_duplicate_detection_never_auto_merges_and_requires_admin_review(
    client: AsyncClient,
    citizen_user: User,
    citizen_two: User,
    admin_user: User,
) -> None:
    base_a = {
        "title": "Five people trapped on second floor Anna Street",
        "description": "Rising flood water entered building. Five people trapped upstairs, elderly needs medical aid.",
        "category": "PEOPLE_TRAPPED",
        "latitude": 13.0604,
        "longitude": 80.2496,
        "run_ai_processing": False,
    }
    base_b = {
        "title": "Five people trapped upstairs near Anna Street",
        "description": "Flood water entered Anna Street building. Five people trapped on second floor, elderly needs medical help.",
        "category": "PEOPLE_TRAPPED",
        "latitude": 13.0608,
        "longitude": 80.2499,
        "run_ai_processing": False,
    }
    distant = {
        "title": "Minor pothole waterlogging south market",
        "description": "Small puddle near market road, traffic slow.",
        "category": "WATERLOGGING",
        "latitude": 13.2000,
        "longitude": 80.4000,
        "run_ai_processing": False,
    }

    r1 = await client.post("/api/v1/incidents", json=base_a, headers=auth_headers_for(citizen_user))
    r2 = await client.post("/api/v1/incidents", json=base_b, headers=auth_headers_for(citizen_two))
    r3 = await client.post("/api/v1/incidents", json=distant, headers=auth_headers_for(citizen_user))
    assert r1.status_code == r2.status_code == r3.status_code == 201

    id1, id2 = r1.json()["id"], r2.json()["id"]

    # Both incidents remain separate (NEVER auto-merged)
    inc1_check = await client.get(f"/api/v1/incidents/{id1}", headers=auth_headers_for(admin_user))
    inc2_check = await client.get(f"/api/v1/incidents/{id2}", headers=auth_headers_for(admin_user))
    assert inc1_check.json()["status"] == "REPORTED"
    assert inc2_check.json()["status"] == "REPORTED"

    # Pending duplicate list contains the candidate pair
    pending = await client.get("/api/v1/duplicates/pending", headers=auth_headers_for(admin_user))
    assert pending.status_code == 200
    items = pending.json()
    assert len(items) == 1
    dup = items[0]
    assert {dup["incident_id"], dup["candidate_incident_id"]} == {id1, id2}
    assert dup["evidence"]["auto_merged"] is False
    assert dup["review_status"] == "PENDING"

    # Citizen cannot review duplicates
    denied = await client.post(
        f"/api/v1/duplicates/{dup['id']}/review",
        json={"decision": "DISMISSED"},
        headers=auth_headers_for(citizen_user),
    )
    assert denied.status_code == 403

    # Admin dismisses or confirms duplicate candidate
    reviewed = await client.post(
        f"/api/v1/duplicates/{dup['id']}/review",
        json={"decision": "CONFIRMED_DUPLICATE", "notes": "Verified same household."},
        headers=auth_headers_for(admin_user),
    )
    assert reviewed.status_code == 200
    assert reviewed.json()["review_status"] == "CONFIRMED_DUPLICATE"
