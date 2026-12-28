"""Tests for relief resource inventory, atomic allocation, release, and analytics."""

import pytest
from httpx import AsyncClient

from app.models.user import User
from tests.conftest import auth_headers_for


@pytest.mark.asyncio
async def test_resource_allocation_prevents_negative_inventory(
    client: AsyncClient, admin_user: User
) -> None:
    created = await client.post(
        "/api/v1/resources",
        json={
            "name": "Drinking Water Cartons",
            "category": "DRINKING_WATER",
            "unit": "cartons",
            "available_quantity": 10,
            "storage_location": "Central Depot",
            "latitude": 13.05,
            "longitude": 80.24,
        },
        headers=auth_headers_for(admin_user),
    )
    assert created.status_code == 201
    res_id = created.json()["id"]

    # Over-allocation must fail without altering stock
    over = await client.post(
        "/api/v1/resources/allocate",
        json={"resource_id": res_id, "quantity": 15},
        headers=auth_headers_for(admin_user),
    )
    assert over.status_code == 409
    assert over.json()["error"]["code"] == "INSUFFICIENT_INVENTORY"

    # Valid allocation reserves 6
    alloc = await client.post(
        "/api/v1/resources/allocate",
        json={"resource_id": res_id, "quantity": 6, "notes": "Urgent ward delivery"},
        headers=auth_headers_for(admin_user),
    )
    assert alloc.status_code == 201
    alloc_id = alloc.json()["id"]

    mid = await client.get(f"/api/v1/resources/{res_id}", headers=auth_headers_for(admin_user))
    assert mid.json()["available_quantity"] == 4
    assert mid.json()["reserved_quantity"] == 6

    # Releasing allocation restores stock back to 10/0
    rel = await client.patch(
        f"/api/v1/resources/allocations/{alloc_id}",
        json={"status": "RELEASED", "notes": "No longer needed"},
        headers=auth_headers_for(admin_user),
    )
    assert rel.status_code == 200

    final = await client.get(f"/api/v1/resources/{res_id}", headers=auth_headers_for(admin_user))
    assert final.json()["available_quantity"] == 10
    assert final.json()["reserved_quantity"] == 0

    # Analytics endpoints respond cleanly
    for path in (
        "/api/v1/analytics/overview",
        "/api/v1/analytics/incidents",
        "/api/v1/analytics/priorities",
        "/api/v1/analytics/rescue-performance",
        "/api/v1/analytics/resources",
    ):
        a = await client.get(path, headers=auth_headers_for(admin_user))
        assert a.status_code == 200
