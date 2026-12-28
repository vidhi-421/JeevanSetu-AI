"""Authentication, registration, refresh-token rotation, and revocation service."""

from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import ConflictException, UnauthorizedException
from app.core.permissions import UserRole
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.user import RefreshToken, User
from app.schemas.auth import AccessTokenResponse, LoginRequest, RegisterRequest, TokenResponse
from app.schemas.user import AdminUserCreateRequest, UserResponse
from app.services.notification_service import log_audit_event
from app.utils.helpers import ensure_utc, utc_now


async def _issue_token_pair(
    db: AsyncSession,
    user: User,
    user_agent: str | None = None,
) -> tuple[str, str, int, object]:
    access_token, _access_jti, access_exp = create_access_token(
        subject=user.id,
        role=user.role,
    )
    refresh_token, refresh_jti, refresh_exp = create_refresh_token(
        subject=user.id,
        role=user.role,
    )
    db.add(
        RefreshToken(
            user_id=user.id,
            token_jti=refresh_jti,
            token_hash=hash_token(refresh_token),
            expires_at=refresh_exp,
            user_agent=user_agent[:500] if user_agent else None,
            created_at=utc_now(),
        )
    )
    expires_in = settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60
    return access_token, refresh_token, expires_in, access_exp


async def register_citizen(
    db: AsyncSession,
    payload: RegisterRequest,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> TokenResponse:
    """Register a new CITIZEN account. Never accepts a caller-provided role."""
    email_normalized = payload.email.strip().lower()
    existing = await db.execute(select(User).where(User.email == email_normalized))
    if existing.scalar_one_or_none() is not None:
        raise ConflictException("An account with this email already exists", code="EMAIL_EXISTS")

    user = User(
        full_name=payload.full_name.strip(),
        email=email_normalized,
        phone=payload.phone.strip() if payload.phone else None,
        password_hash=hash_password(payload.password),
        role=UserRole.CITIZEN.value,
        preferred_language=payload.preferred_language,
        is_active=True,
        last_login_at=utc_now(),
    )
    db.add(user)
    await db.flush()

    access_token, refresh_token, expires_in, access_exp = await _issue_token_pair(
        db, user, user_agent=user_agent
    )
    await log_audit_event(
        db,
        action="USER_REGISTERED",
        entity_type="user",
        entity_id=user.id,
        actor_id=user.id,
        details={"role": user.role},
        ip_address=ip_address,
    )
    await db.commit()
    await db.refresh(user)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in_seconds=expires_in,
        expires_at=access_exp,  # type: ignore[arg-type]
        user=UserResponse.model_validate(user),
    )


async def create_privileged_user(
    db: AsyncSession,
    payload: AdminUserCreateRequest,
    actor: User,
    ip_address: str | None = None,
) -> User:
    """Admin-only creation of ADMIN / RESCUE_TEAM / CITIZEN accounts."""
    email_normalized = payload.email.strip().lower()
    existing = await db.execute(select(User).where(User.email == email_normalized))
    if existing.scalar_one_or_none() is not None:
        raise ConflictException("An account with this email already exists", code="EMAIL_EXISTS")

    user = User(
        full_name=payload.full_name.strip(),
        email=email_normalized,
        phone=payload.phone.strip() if payload.phone else None,
        password_hash=hash_password(payload.password),
        role=payload.role.value,
        preferred_language=payload.preferred_language,
        is_active=True,
    )
    db.add(user)
    await db.flush()
    await log_audit_event(
        db,
        action="ADMIN_USER_CREATED",
        entity_type="user",
        entity_id=user.id,
        actor_id=actor.id,
        details={"role": user.role, "email": user.email},
        ip_address=ip_address,
    )
    await db.commit()
    await db.refresh(user)
    return user


async def authenticate_user(
    db: AsyncSession,
    payload: LoginRequest,
    user_agent: str | None = None,
    ip_address: str | None = None,
) -> TokenResponse:
    """Authenticate user credentials and issue JWT access + refresh tokens."""
    email_normalized = payload.email.strip().lower()
    result = await db.execute(select(User).where(User.email == email_normalized))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.password_hash):
        raise UnauthorizedException("Invalid email or password", code="INVALID_CREDENTIALS")
    if not user.is_active:
        raise UnauthorizedException("This account has been deactivated", code="ACCOUNT_DISABLED")

    user.last_login_at = utc_now()
    access_token, refresh_token, expires_in, access_exp = await _issue_token_pair(
        db, user, user_agent=user_agent
    )
    await log_audit_event(
        db,
        action="USER_LOGIN",
        entity_type="user",
        entity_id=user.id,
        actor_id=user.id,
        ip_address=ip_address,
    )
    await db.commit()
    await db.refresh(user)

    return TokenResponse(
        access_token=access_token,
        refresh_token=refresh_token,
        expires_in_seconds=expires_in,
        expires_at=access_exp,  # type: ignore[arg-type]
        user=UserResponse.model_validate(user),
    )


async def refresh_tokens(
    db: AsyncSession,
    raw_refresh_token: str,
    user_agent: str | None = None,
) -> AccessTokenResponse:
    """Rotate refresh token securely; reject revoked or reused tokens."""
    payload = decode_token(raw_refresh_token, expected_type="refresh")
    jti = payload["jti"]
    token_hash = hash_token(raw_refresh_token)

    result = await db.execute(
        select(RefreshToken).where(
            RefreshToken.token_jti == jti,
            RefreshToken.token_hash == token_hash,
        )
    )
    stored = result.scalar_one_or_none()
    if stored is None or stored.revoked_at is not None:
        raise UnauthorizedException("Refresh token is invalid or revoked", code="TOKEN_REVOKED")

    expires_at = ensure_utc(stored.expires_at)
    if expires_at is not None and expires_at <= utc_now():
        raise UnauthorizedException("Refresh token has expired", code="TOKEN_EXPIRED")

    user_result = await db.execute(select(User).where(User.id == UUID(payload["sub"])))
    user = user_result.scalar_one_or_none()
    if user is None or not user.is_active:
        raise UnauthorizedException("User account is inactive or missing", code="ACCOUNT_DISABLED")

    # Rotate: revoke old refresh token and issue a fresh pair
    stored.revoked_at = utc_now()
    access_token, new_refresh_token, expires_in, access_exp = await _issue_token_pair(
        db, user, user_agent=user_agent
    )
    await db.commit()

    return AccessTokenResponse(
        access_token=access_token,
        refresh_token=new_refresh_token,
        expires_in_seconds=expires_in,
        expires_at=access_exp,  # type: ignore[arg-type]
    )


async def revoke_refresh_token(
    db: AsyncSession,
    user: User,
    raw_refresh_token: str | None = None,
) -> None:
    """Revoke a specific refresh token or all active tokens for the user on logout."""
    now = utc_now()
    if raw_refresh_token:
        token_hash = hash_token(raw_refresh_token)
        await db.execute(
            update(RefreshToken)
            .where(
                RefreshToken.user_id == user.id,
                RefreshToken.token_hash == token_hash,
                RefreshToken.revoked_at.is_(None),
            )
            .values(revoked_at=now)
        )
    else:
        await db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user.id, RefreshToken.revoked_at.is_(None))
            .values(revoked_at=now)
        )
    await log_audit_event(
        db,
        action="USER_LOGOUT",
        entity_type="user",
        entity_id=user.id,
        actor_id=user.id,
    )
    await db.commit()
