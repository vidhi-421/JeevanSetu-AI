"""Shared FastAPI dependencies for authentication and role-based access control."""

from collections.abc import Callable, Coroutine
from typing import Any
from uuid import UUID

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import ForbiddenException, UnauthorizedException
from app.core.permissions import UserRole, has_role
from app.core.security import decode_token
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Validate Bearer JWT access token and load the active user from DB."""
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise UnauthorizedException("Missing or invalid Authorization Bearer header")

    payload = decode_token(credentials.credentials, expected_type="access")
    try:
        user_id = UUID(payload["sub"])
    except (ValueError, KeyError) as exc:
        raise UnauthorizedException("Invalid token subject") from exc

    user = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if user is None:
        raise UnauthorizedException("Authenticated user no longer exists")
    if not user.is_active:
        raise UnauthorizedException("User account is deactivated", code="ACCOUNT_DISABLED")
    return user


def require_roles(
    *allowed_roles: UserRole,
) -> Callable[[User], Coroutine[Any, Any, User]]:
    """Dependency factory enforcing RBAC based strictly on the DB user's role."""

    async def _checker(current_user: User = Depends(get_current_user)) -> User:
        if not has_role(current_user.role, allowed_roles):
            allowed_str = ", ".join(r.value for r in allowed_roles)
            raise ForbiddenException(
                f"Access denied. Required role: {allowed_str}.",
                code="INSUFFICIENT_ROLE",
            )
        return current_user

    return _checker


require_admin = require_roles(UserRole.ADMIN)
require_admin_or_rescue = require_roles(UserRole.ADMIN, UserRole.RESCUE_TEAM)
