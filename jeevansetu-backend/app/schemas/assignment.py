"""Rescue assignment request/response schemas."""

from datetime import datetime
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base_mixins import AssignmentStatus
from app.schemas.common import ORMBase


class AssignmentCreateRequest(BaseModel):
    incident_id: UUID
    team_id: UUID
    instructions: str | None = Field(default=None, max_length=2000)


class AssignmentAcknowledgeRequest(BaseModel):
    notes: str | None = Field(default=None, max_length=1000)


class AssignmentStatusUpdateRequest(BaseModel):
    status: AssignmentStatus
    progress_notes: str | None = Field(default=None, max_length=2000)
    resource_requests: str | None = Field(default=None, max_length=2000)


class AssignmentResponse(ORMBase):
    id: UUID
    incident_id: UUID
    team_id: UUID
    assigned_by_id: UUID | None
    status: AssignmentStatus
    instructions: str | None
    progress_notes: str | None
    resource_requests: str | None
    assigned_at: datetime
    acknowledged_at: datetime | None
    completed_at: datetime | None
    created_at: datetime
    updated_at: datetime
