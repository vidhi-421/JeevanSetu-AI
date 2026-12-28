"""Tests for rescue team assignment workflow, completion, and WebSocket auth."""

from typing import Any

import pytest
from fastapi.testclient import TestClient
from httpx import AsyncClient
from starlette.websockets import WebSocketDisconnect

from app.core.security import create_access_token
from app.main import app
from app.models.rescue_team import RescueTeam
from app.models.user import User
from tests.conftest import auth_headers_for


@pytest.mark.asyncio
async def test_full_end_to_end_rescue_lifecycle(
    client: AsyncClient,
    citizen_user: User,
    admin_user: User,
    rescue_user: User,
    rescue_team: RescueTeam,
    sample_incident_payload: dict[str, Any],
) -> None:
    # 1. Citizen submits incident
    inc_resp = await client.post(
        "/api/v1/incidents",
        json=sample_incident_payload,
        headers=auth_headers_for(citizen_user),
    )
    assert inc_resp.status_code == 201
    inc_id = inc_resp.json()["id"]

    # 2. Assigning BEFORE human verification must fail
    premature = await client.post(
        "/api/v1/assignments",
        json={"incident_id": inc_id, "team_id": str(rescue_team.id)},
        headers=auth_headers_for(admin_user),
    )
    assert premature.status_code == 400

    # 3. Admin verifies incident
    verify = await client.post(
        f"/api/v1/incidents/{inc_id}/verify",
        json={"verified_priority": "CRITICAL"},
        headers=auth_headers_for(admin_user),
    )
    assert verify.status_code == 200

    # 4. Admin assigns rescue team
    assign = await client.post(
        "/api/v1/assignments",
        json={
            "incident_id": inc_id,
            "team_id": str(rescue_team.id),
            "instructions": "Take boat and trauma kit.",
        },
        headers=auth_headers_for(admin_user),
    )
    assert assign.status_code == 201
    assignment_id = assign.json()["id"]

    # Team becomes BUSY
    team_busy = await client.get(
        f"/api/v1/teams/{rescue_team.id}",
        headers=auth_headers_for(admin_user),
    )
    assert team_busy.json()["availability_status"] == "BUSY"

    # 5. Rescue team acknowledges assignment
    ack = await client.patch(
        f"/api/v1/assignments/{assignment_id}/acknowledge",
        json={"notes": "Team departing now."},
        headers=auth_headers_for(rescue_user),
    )
    assert ack.status_code == 200
    assert ack.json()["status"] == "ACKNOWLEDGED"

    # 6. Rescue team completes response
    comp = await client.patch(
        f"/api/v1/assignments/{assignment_id}/status",
        json={"status": "COMPLETED", "progress_notes": "All 5 people safely evacuated."},
        headers=auth_headers_for(rescue_user),
    )
    assert comp.status_code == 200
    assert comp.json()["status"] == "COMPLETED"

    # Incident is RESOLVED and team is AVAILABLE again
    resolved = await client.get(f"/api/v1/incidents/{inc_id}", headers=auth_headers_for(admin_user))
    assert resolved.json()["status"] == "RESOLVED"

    team_free = await client.get(
        f"/api/v1/teams/{rescue_team.id}",
        headers=auth_headers_for(admin_user),
    )
    assert team_free.json()["availability_status"] == "AVAILABLE"


@pytest.mark.asyncio
async def test_websocket_rejects_unauthenticated_and_accepts_valid_jwt(
    db_session: Any, admin_user: User
) -> None:
    token, _, _ = create_access_token(subject=admin_user.id, role=admin_user.role)
    with TestClient(app) as tc:
        # Missing token must be rejected
        with pytest.raises(WebSocketDisconnect):
            with tc.websocket_connect("/ws"):
                pass

        # Valid JWT connects and receives CONNECTED + PONG
        with tc.websocket_connect(f"/ws?token={token}") as ws:
            hello = ws.receive_json()
            assert hello["event"] == "CONNECTED"
            assert hello["data"]["role"] == "ADMIN"
            ws.send_text("ping")
            pong = ws.receive_json()
            assert pong["event"] == "PONG"
