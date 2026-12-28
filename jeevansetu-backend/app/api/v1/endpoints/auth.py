"""Authentication endpoints."""

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import limit_requests
from app.models.user import User
from app.schemas.auth import (
    AccessTokenResponse,
    LoginRequest,
    LogoutRequest,
    RefreshTokenRequest,
    RegisterRequest,
    TokenResponse,
)
from app.schemas.common import MessageResponse
from app.schemas.user import UserResponse
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])

auth_rate_limit = limit_requests("auth", lambda: settings.RATE_LIMIT_AUTH_PER_MINUTE)


def _client_ip(request: Request) -> str | None:
    forwarded = request.headers.get("X-Forwarded-For")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else None


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(auth_rate_limit)],
    summary="Register a new citizen account",
)
async def register(
    payload: RegisterRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """Self-registration always assigns the CITIZEN role server-side."""
    return await auth_service.register_citizen(
        db=db,
        payload=payload,
        user_agent=request.headers.get("User-Agent"),
        ip_address=_client_ip(request),
    )


@router.post(
    "/login",
    response_model=TokenResponse,
    dependencies=[Depends(auth_rate_limit)],
    summary="Authenticate and receive JWT access and refresh tokens",
)
async def login(
    payload: LoginRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    return await auth_service.authenticate_user(
        db=db,
        payload=payload,
        user_agent=request.headers.get("User-Agent"),
        ip_address=_client_ip(request),
    )


@router.post(
    "/refresh",
    response_model=AccessTokenResponse,
    dependencies=[Depends(auth_rate_limit)],
    summary="Rotate a valid refresh token for a new token pair",
)
async def refresh(
    payload: RefreshTokenRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> AccessTokenResponse:
    return await auth_service.refresh_tokens(
        db=db,
        raw_refresh_token=payload.refresh_token,
        user_agent=request.headers.get("User-Agent"),
    )


@router.post(
    "/logout",
    response_model=MessageResponse,
    summary="Revoke refresh token(s) for the current user",
)
async def logout(
    payload: LogoutRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await auth_service.revoke_refresh_token(
        db=db,
        user=current_user,
        raw_refresh_token=payload.refresh_token,
    )
    return MessageResponse(message="Logged out successfully; refresh token(s) revoked.")


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Get the currently authenticated user's profile",
)
async def get_me(current_user: User = Depends(get_current_user)) -> UserResponse:
    return UserResponse.model_validate(current_user)
