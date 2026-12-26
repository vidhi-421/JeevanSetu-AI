"""Rescue team request/response schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field

from app.models.base_mixins import TeamAvailabilityStatus
from app.schemas.common import ORMBase


class RescueTeamCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    leader_name: str = Field(..., min_length=2, max_length=120)
    leader_user_id: UUID | None = None
    contact_phone: str = Field(..., min_length=5, max_length=32)
    contact_email: EmailStr | None = None
    team_size: int = Field(default=4, ge=1, le=200)
    availability_status: TeamAvailabilityStatus = TeamAvailabilityStatus.AVAILABLE
    current_latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    current_longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    base_location: str | None = Field(default=None, max_length=255)
    equipment: list[str] = Field(default_factory=list)
    notes: str | None = Field(default=None, max_length=1000)


class RescueTeamUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    leader_name: str | None = Field(default=None, min_length=2, max_length=120)
    leader_user_id: UUID | None = None
    contact_phone: str | None = Field(default=None, min_length=5, max_length=32)
    contact_email: EmailStr | None = None
    team_size: int | None = Field(default=None, ge=1, le=200)
    current_latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    current_longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    base_location: str | None = Field(default=None, max_length=255)
    equipment: list[str] | None = None
    notes: str | None = Field(default=None, max_length=1000)


class RescueTeamAvailabilityRequest(BaseModel):
    availability_status: TeamAvailabilityStatus
    current_latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    current_longitude: float | None = Field(default=None, ge=-180.0, le=180.0)


class RescueTeamResponse(ORMBase):
    id: UUID
    name: str
    leader_name: str
    leader_user_id: UUID | None
    contact_phone: str
    contact_email: EmailStr | None
    team_size: int
    availability_status: TeamAvailabilityStatus
    current_latitude: float | None
    current_longitude: float | None
    base_location: str | None
    equipment: list[str] | None
    notes: str | None
    created_at: datetime
    updated_at: datetime
