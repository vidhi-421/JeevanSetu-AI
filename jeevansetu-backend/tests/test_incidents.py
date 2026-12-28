"""Tests for incident submission, permissions, lifecycle, uploads, and map privacy."""

from typing import Any

import pytest
from httpx import AsyncClient

from app.models.user import User
from tests.conftest import auth_headers_for


@pytest.mark.asyncio
async def test_citizen_report_isolation_and_history(
    client: AsyncClient,
    citizen_user: User,
    citizen_two: User,
    admin_user: User,
    sample_incident_payload: dict[str, Any],
) -> None:
    created = await client.post(
        "/api/v1/incidents",
        json=sample_incident_payload,
        headers=auth_headers_for(citizen_user),
    )
    assert created.status_code == 201
    inc = created.json()
    inc_id = inc["id"]
    assert inc["status"] == "REPORTED"
    assert inc["verification_status"] == "PENDING"

    # Another citizen must NOT access private incident details
    forbidden = await client.get(
        f"/api/v1/incidents/{inc_id}",
        headers=auth_headers_for(citizen_two),
    )
    assert forbidden.status_code == 403

    # Listing for citizen_two must not include citizen_user's incident
    other_list = await client.get("/api/v1/incidents", headers=auth_headers_for(citizen_two))
    assert other_list.status_code == 200
    assert other_list.json()["pagination"]["total"] == 0

    # Admin sees it and verifies it
    verify = await client.post(
        f"/api/v1/incidents/{inc_id}/verify",
        json={"verified_priority": "CRITICAL", "remarks": "Confirmed via phone"},
        headers=auth_headers_for(admin_user),
    )
    assert verify.status_code == 200
    assert verify.json()["status"] == "VERIFIED"
    assert verify.json()["verified_priority"] == "CRITICAL"

    # Invalid direct transition VERIFIED -> REPORTED must be rejected
    bad_transition = await client.patch(
        f"/api/v1/incidents/{inc_id}/status",
        json={"status": "REPORTED"},
        headers=auth_headers_for(admin_user),
    )
    assert bad_transition.status_code == 422
    assert bad_transition.json()["error"]["code"] == "INVALID_STATUS_TRANSITION"

    # History contains creation and verification entries
    hist = await client.get(
        f"/api/v1/incidents/{inc_id}/history",
        headers=auth_headers_for(citizen_user),
    )
    assert hist.status_code == 200
    statuses = [h["new_status"] for h in hist.json()]
    assert "REPORTED" in statuses
    assert "VERIFIED" in statuses


@pytest.mark.asyncio
async def test_public_map_geojson_hides_contact_details(
    client: AsyncClient,
    citizen_user: User,
    sample_incident_payload: dict[str, Any],
) -> None:
    payload = {
        **sample_incident_payload,
        "contact_name": "Secret Person",
        "contact_phone": "+91-9999988888",
    }
    created = await client.post(
        "/api/v1/incidents",
        json=payload,
        headers=auth_headers_for(citizen_user),
    )
    assert created.status_code == 201

    geojson_resp = await client.get(
        "/api/v1/maps/incidents",
        params={"bbox": "80.0,12.9,80.5,13.2"},
    )
    assert geojson_resp.status_code == 200
    fc = geojson_resp.json()
    assert fc["type"] == "FeatureCollection"
    assert len(fc["features"]) == 1
    props = fc["features"][0]["properties"]
    assert "contact_phone" not in props
    assert "contact_name" not in props
    assert "reporter_id" not in props
    assert fc["features"][0]["geometry"]["type"] == "Point"
    assert fc["features"][0]["geometry"]["coordinates"] == [80.2496, 13.0604]


@pytest.mark.asyncio
async def test_image_upload_validation(
    client: AsyncClient,
    citizen_user: User,
    sample_incident_payload: dict[str, Any],
) -> None:
    created = await client.post(
        "/api/v1/incidents",
        json=sample_incident_payload,
        headers=auth_headers_for(citizen_user),
    )
    inc_id = created.json()["id"]

    # Reject unsupported MIME type
    bad_type = await client.post(
        f"/api/v1/incidents/{inc_id}/attachments",
        files={"file": ("evil.txt", b"not an image", "text/plain")},
        headers=auth_headers_for(citizen_user),
    )
    assert bad_type.status_code == 400

    # Reject spoofed PNG magic bytes
    spoof = await client.post(
        f"/api/v1/incidents/{inc_id}/attachments",
        files={"file": ("fake.png", b"not-png-bytes", "image/png")},
        headers=auth_headers_for(citizen_user),
    )
    assert spoof.status_code == 400

    # Accept valid PNG header bytes
    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    ok = await client.post(
        f"/api/v1/incidents/{inc_id}/attachments",
        files={"file": ("flood_scene.png", valid_png, "image/png")},
        headers=auth_headers_for(citizen_user),
    )
    assert ok.status_code == 201
    assert ok.json()["content_type"] == "image/png"
