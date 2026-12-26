"""Authentication: register (citizen only), login, refresh rotation, logout, me."""

from datetime import UTC, datetime

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel
from sqlalchemy import select

from app.api.deps import DB, CurrentUser
from app.core.config import settings
from app.core.exceptions import ConflictException, NotFoundException, UnauthorizedException
from app.core.permissions import UserRole
from app.core.rate_limit import limit_requests
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models import RefreshToken, User
from app.schemas.auth import (
    LoginRequest,
    LogoutRequest,
    RefreshTokenRequest,
    RegisterRequest,
    TokenResponse,
)
from app.schemas.common import MessageResponse
from app.schemas.user import UserResponse
from app.seed import DEMO_USERS
from app.services.audit import record_audit

router = APIRouter(prefix="/auth", tags=["auth"])
auth_limit = Depends(limit_requests("auth", lambda: settings.RATE_LIMIT_AUTH_PER_MINUTE))


async def _issue_tokens(db: DB, user: User, request: Request) -> TokenResponse:
    access, _, access_exp = create_access_token(user.id, user.role)
    refresh, jti, refresh_exp = create_refresh_token(user.id, user.role)
    db.add(
        RefreshToken(
            user_id=user.id,
            token_jti=jti,
            token_hash=hash_token(refresh),
            expires_at=refresh_exp,
            user_agent=request.headers.get("user-agent"),
            created_at=datetime.now(UTC),
        )
    )
    await db.commit()
    await db.refresh(user)
    return TokenResponse(
        access_token=access,
        refresh_token=refresh,
        expires_in_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        expires_at=access_exp,
        user=UserResponse.model_validate(user),
    )


@router.post("/register", response_model=TokenResponse, status_code=201, dependencies=[auth_limit])
async def register(payload: RegisterRequest, db: DB, request: Request) -> TokenResponse:
    email = payload.email.lower()
    if await db.scalar(select(User).where(User.email == email)):
        raise ConflictException("An account with this email already exists", code="EMAIL_TAKEN")
    user = User(
        full_name=payload.full_name,
        email=email,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role=UserRole.CITIZEN.value,
        preferred_language=payload.preferred_language,
    )
    db.add(user)
    await db.flush()
    await record_audit(db, user.id, "user.register", "user", user.id)
    return await _issue_tokens(db, user, request)


@router.post("/login", response_model=TokenResponse, dependencies=[auth_limit])
async def login(payload: LoginRequest, db: DB, request: Request) -> TokenResponse:
    user = await db.scalar(select(User).where(User.email == payload.email.lower()))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise UnauthorizedException("Invalid email or password", code="INVALID_CREDENTIALS")
    if not user.is_active:
        raise UnauthorizedException("Account is disabled", code="ACCOUNT_DISABLED")
    user.last_login_at = datetime.now(UTC)
    await record_audit(db, user.id, "user.login", "user", user.id)
    return await _issue_tokens(db, user, request)


@router.post("/refresh", response_model=TokenResponse, dependencies=[auth_limit])
async def refresh(payload: RefreshTokenRequest, db: DB, request: Request) -> TokenResponse:
    claims = decode_token(payload.refresh_token, expected_type="refresh")
    stored = await db.scalar(select(RefreshToken).where(RefreshToken.token_jti == claims["jti"]))
    if (
        stored is None
        or stored.revoked_at is not None
        or stored.token_hash != hash_token(payload.refresh_token)
    ):
        raise UnauthorizedException("Refresh token is invalid or revoked", code="INVALID_REFRESH")
    stored.revoked_at = datetime.now(UTC)
    user = await db.get(User, stored.user_id)
    if user is None or not user.is_active:
        raise UnauthorizedException()
    return await _issue_tokens(db, user, request)


@router.post("/logout", response_model=MessageResponse)
async def logout(payload: LogoutRequest, db: DB, user: CurrentUser) -> MessageResponse:
    if payload.refresh_token:
        try:
            claims = decode_token(payload.refresh_token, expected_type="refresh")
            stored = await db.scalar(
                select(RefreshToken).where(RefreshToken.token_jti == claims["jti"])
            )
            if stored and stored.user_id == user.id:
                stored.revoked_at = datetime.now(UTC)
        except UnauthorizedException:
            pass
    await db.commit()
    return MessageResponse(message="Signed out")


@router.get("/me", response_model=UserResponse)
async def me(user: CurrentUser) -> User:
    return user


class DemoLoginRequest(BaseModel):
    role: UserRole


@router.post("/demo-login", response_model=TokenResponse, dependencies=[auth_limit])
async def demo_login(payload: DemoLoginRequest, db: DB, request: Request) -> TokenResponse:
    """Development-only: sign in as a seeded fictional demo account. Disabled outside development."""
    if settings.ENVIRONMENT not in ("development", "test"):
        raise NotFoundException()
    email = next((e for _, e, r in DEMO_USERS if r == payload.role), None)
    user = await db.scalar(select(User).where(User.email == email))
    if user is None:
        raise NotFoundException("Demo account not seeded")
    return await _issue_tokens(db, user, request)
