"""Relief resource and allocation request/response schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base_mixins import AllocationStatus, ResourceCategory
from app.schemas.common import ORMBase


class ResourceCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    category: ResourceCategory
    unit: str = Field(default="units", min_length=1, max_length=32)
    available_quantity: int = Field(..., ge=0)
    reserved_quantity: int = Field(default=0, ge=0)
    storage_location: str = Field(..., min_length=2, max_length=255)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    notes: str | None = Field(default=None, max_length=1000)


class ResourceUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=160)
    category: ResourceCategory | None = None
    unit: str | None = Field(default=None, min_length=1, max_length=32)
    available_quantity: int | None = Field(default=None, ge=0)
    reserved_quantity: int | None = Field(default=None, ge=0)
    storage_location: str | None = Field(default=None, min_length=2, max_length=255)
    latitude: float | None = Field(default=None, ge=-90.0, le=90.0)
    longitude: float | None = Field(default=None, ge=-180.0, le=180.0)
    notes: str | None = Field(default=None, max_length=1000)


class ResourceAllocateRequest(BaseModel):
    resource_id: UUID
    quantity: int = Field(..., gt=0)
    incident_id: UUID | None = None
    team_id: UUID | None = None
    notes: str | None = Field(default=None, max_length=1000)


class ResourceAllocationStatusUpdateRequest(BaseModel):
    status: AllocationStatus
    notes: str | None = Field(default=None, max_length=1000)


class ResourceResponse(ORMBase):
    id: UUID
    name: str
    category: ResourceCategory
    unit: str
    available_quantity: int
    reserved_quantity: int
    storage_location: str
    latitude: float | None
    longitude: float | None
    notes: str | None
    created_at: datetime
    updated_at: datetime


class ResourceAllocationResponse(ORMBase):
    id: UUID
    resource_id: UUID
    incident_id: UUID | None
    team_id: UUID | None
    allocated_by_id: UUID | None
    quantity: int
    status: AllocationStatus
    notes: str | None
    allocated_at: datetime
    created_at: datetime
    updated_at: datetime
