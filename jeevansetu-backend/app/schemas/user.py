"""User schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.core.permissions import UserRole
from app.schemas.common import ORMBase
from app.services.languages import LANGUAGE_CODE_PATTERN


class UserResponse(ORMBase):
    id: UUID
    full_name: str
    email: EmailStr
    phone: str | None
    role: UserRole
    preferred_language: str
    is_active: bool
    last_login_at: datetime | None
    created_at: datetime
    updated_at: datetime


class UserUpdateRequest(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=120)
    phone: str | None = Field(default=None, max_length=32)
    preferred_language: str | None = Field(default=None, pattern=LANGUAGE_CODE_PATTERN)


class AdminUserCreateRequest(BaseModel):
    """Admin-only endpoint to provision RESCUE_TEAM or ADMIN accounts."""

    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    phone: str | None = Field(default=None, max_length=32)
    role: UserRole
    preferred_language: str = Field(default="en", pattern=LANGUAGE_CODE_PATTERN)


class AdminUserStatusUpdateRequest(BaseModel):
    is_active: bool
