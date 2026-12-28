"""Tests for authentication, JWT refresh rotation, logout revocation, and RBAC."""

import pytest
from httpx import AsyncClient

from app.core.permissions import UserRole
from app.models.user import User
from tests.conftest import auth_headers_for


@pytest.mark.asyncio
async def test_register_always_assigns_citizen_role(client: AsyncClient) -> None:
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Attempted Admin",
            "email": "attacker@example.com",
            "password": "Password@123",
            "role": "ADMIN",  # Must be ignored server-side
        },
    )
    assert resp.status_code == 201
    data = resp.json()
    assert data["user"]["role"] == UserRole.CITIZEN.value
    assert data["access_token"]
    assert data["refresh_token"]


@pytest.mark.asyncio
async def test_duplicate_email_registration_rejected(client: AsyncClient) -> None:
    payload = {
        "full_name": "First User",
        "email": "dup@example.com",
        "password": "Password@123",
    }
    first = await client.post("/api/v1/auth/register", json=payload)
    assert first.status_code == 201
    second = await client.post("/api/v1/auth/register", json=payload)
    assert second.status_code == 409
    assert second.json()["error"]["code"] == "EMAIL_EXISTS"


@pytest.mark.asyncio
async def test_login_refresh_rotation_and_logout(client: AsyncClient) -> None:
    await client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Flow User",
            "email": "flow@example.com",
            "password": "Password@123",
        },
    )
    bad = await client.post(
        "/api/v1/auth/login",
        json={"email": "flow@example.com", "password": "WrongPassword"},
    )
    assert bad.status_code == 401

    login = await client.post(
        "/api/v1/auth/login",
        json={"email": "flow@example.com", "password": "Password@123"},
    )
    assert login.status_code == 200
    tokens = login.json()
    access = tokens["access_token"]
    refresh = tokens["refresh_token"]

    me = await client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {access}"})
    assert me.status_code == 200
    assert me.json()["email"] == "flow@example.com"

    # Rotate refresh token
    rotated = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
    assert rotated.status_code == 200
    new_refresh = rotated.json()["refresh_token"]
    assert new_refresh != refresh

    # Old refresh token must be rejected
    reused = await client.post("/api/v1/auth/refresh", json={"refresh_token": refresh})
    assert reused.status_code == 401

    # Logout revokes active refresh token
    logout = await client.post(
        "/api/v1/auth/logout",
        json={"refresh_token": new_refresh},
        headers={"Authorization": f"Bearer {rotated.json()['access_token']}"},
    )
    assert logout.status_code == 200

    after_logout = await client.post("/api/v1/auth/refresh", json={"refresh_token": new_refresh})
    assert after_logout.status_code == 401


@pytest.mark.asyncio
async def test_unauthenticated_and_rbac_denied(
    client: AsyncClient, citizen_user: User
) -> None:
    assert (await client.get("/api/v1/auth/me")).status_code == 401
    resp = await client.get("/api/v1/analytics/overview", headers=auth_headers_for(citizen_user))
    assert resp.status_code == 403
    assert resp.json()["error"]["code"] == "INSUFFICIENT_ROLE"
