"""User profile and admin user management."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy import select

from app.api.deps import DB, CurrentUser, require_roles
from app.core.exceptions import ConflictException, NotFoundException
from app.core.permissions import UserRole
from app.core.security import hash_password
from app.models import User
from app.schemas.user import (
    AdminUserCreateRequest,
    AdminUserStatusUpdateRequest,
    UserResponse,
    UserUpdateRequest,
)
from app.services.audit import record_audit

router = APIRouter(prefix="/users", tags=["users"])
admin_only = require_roles(UserRole.ADMIN)


@router.patch("/me", response_model=UserResponse)
async def update_me(payload: UserUpdateRequest, db: DB, user: CurrentUser) -> User:
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(user, key, value)
    await record_audit(db, user.id, "user.update_profile", "user", user.id)
    await db.commit()
    await db.refresh(user)
    return user


@router.get("", response_model=list[UserResponse])
async def list_users(db: DB, _: User = Depends(admin_only), role: UserRole | None = None) -> list[User]:
    query = select(User).order_by(User.created_at.desc())
    if role:
        query = query.where(User.role == role.value)
    return list((await db.scalars(query)).all())


@router.post("", response_model=UserResponse, status_code=201)
async def create_user(
    payload: AdminUserCreateRequest, db: DB, admin: User = Depends(admin_only)
) -> User:
    if await db.scalar(select(User).where(User.email == payload.email.lower())):
        raise ConflictException("An account with this email already exists", code="EMAIL_TAKEN")
    user = User(
        full_name=payload.full_name,
        email=payload.email.lower(),
        phone=payload.phone,
        role=payload.role.value,
        preferred_language=payload.preferred_language,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    await db.flush()
    await record_audit(db, admin.id, "user.create", "user", user.id, {"role": user.role})
    await db.commit()
    await db.refresh(user)
    return user


@router.patch("/{user_id}/status", response_model=UserResponse)
async def set_status(
    user_id: UUID, payload: AdminUserStatusUpdateRequest, db: DB, admin: User = Depends(admin_only)
) -> User:
    user = await db.get(User, user_id)
    if user is None:
        raise NotFoundException("User not found")
    user.is_active = payload.is_active
    await record_audit(db, admin.id, "user.set_status", "user", user.id, {"is_active": payload.is_active})
    await db.commit()
    await db.refresh(user)
    return user
