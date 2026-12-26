"""Incident, incident update, and duplicate detection schemas."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel, Field

from app.models.base_mixins import (
    AIProcessingStatus,
    DuplicateReviewStatus,
    IncidentStatus,
    IncidentCategory,
    PriorityLevel,
    VerificationStatus,
)
from app.schemas.common import ORMBase
from app.services.languages import LANGUAGE_CODE_PATTERN


class ImageAttachment(BaseModel):
    filename: str
    content_type: str
    size_bytes: int
    url: str
    uploaded_at: datetime


class IncidentCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=10, max_length=4000)
    language: str = Field(default="en", pattern=LANGUAGE_CODE_PATTERN)
    category: IncidentCategory = IncidentCategory.OTHER
    people_affected: int | None = Field(default=None, ge=0, le=100000)
    people_trapped: int | None = Field(default=None, ge=0, le=100000)
    injuries_reported: bool | None = None
    medical_assistance_required: bool | None = None
    vulnerable_groups: list[str] | None = None
    contact_name: str | None = Field(default=None, max_length=120)
    contact_phone: str | None = Field(default=None, max_length=32)
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    location_description: str | None = Field(default=None, max_length=300)
    reported_at: datetime | None = None
    run_ai_processing: bool = True


class IncidentUpdateRequest(BaseModel):
    """Permitted editable fields (role-checked in service layer)."""

    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, min_length=10, max_length=4000)
    category: IncidentCategory | None = None
    people_affected: int | None = Field(default=None, ge=0, le=100000)
    people_trapped: int | None = Field(default=None, ge=0, le=100000)
    injuries_reported: bool | None = None
    medical_assistance_required: bool | None = None
    vulnerable_groups: list[str] | None = None
    contact_name: str | None = Field(default=None, max_length=120)
    contact_phone: str | None = Field(default=None, max_length=32)
    location_description: str | None = Field(default=None, max_length=300)


class IncidentVerifyRequest(BaseModel):
    verified_priority: PriorityLevel | None = None
    override_reason: str | None = Field(default=None, max_length=1000)
    remarks: str | None = Field(default=None, max_length=1000)


class IncidentRejectRequest(BaseModel):
    reason: str = Field(..., min_length=3, max_length=1000)


class IncidentStatusUpdateRequest(BaseModel):
    status: IncidentStatus
    remarks: str | None = Field(default=None, max_length=1000)


class IncidentPriorityOverrideRequest(BaseModel):
    verified_priority: PriorityLevel
    reason: str = Field(..., min_length=3, max_length=1000)


class IncidentResponse(ORMBase):
    id: UUID
    reporter_id: UUID
    title: str
    original_description: str
    original_language: str
    translated_description: str | None
    ai_summary: str | None
    ai_extraction_data: dict[str, Any] | None
    ai_confidence: float | None
    ai_processing_status: AIProcessingStatus
    ai_processing_error: str | None
    is_simulated: bool

    category: IncidentCategory
    people_affected: int | None
    people_trapped: int | None
    injuries_reported: bool | None
    medical_assistance_required: bool | None
    vulnerable_groups: list[str] | None
    missing_information: list[str] | None

    contact_name: str | None
    contact_phone: str | None

    latitude: float
    longitude: float
    location_description: str | None
    reported_at: datetime

    recommended_priority: PriorityLevel | None
    priority_score: int | None
    priority_explanation: dict[str, Any] | None
    verified_priority: PriorityLevel | None
    priority_override_reason: str | None

    verification_status: VerificationStatus
    verified_by_id: UUID | None
    verified_at: datetime | None
    rejection_reason: str | None

    status: IncidentStatus
    assigned_team_id: UUID | None
    image_attachments: list[dict[str, Any]] | None

    created_at: datetime
    updated_at: datetime


class IncidentUpdateHistoryResponse(ORMBase):
    id: UUID
    incident_id: UUID
    previous_status: str | None
    new_status: str
    updated_by_id: UUID | None
    remarks: str | None
    created_at: datetime


class PotentialDuplicateResponse(ORMBase):
    id: UUID
    incident_id: UUID
    candidate_incident_id: UUID
    distance_meters: float
    time_diff_minutes: float
    text_similarity: float
    combined_score: float
    similarity_method: str
    evidence: dict[str, Any] | None
    review_status: DuplicateReviewStatus
    reviewed_by_id: UUID | None
    reviewed_at: datetime | None
    review_notes: str | None
    created_at: datetime
    updated_at: datetime


class DuplicateReviewRequest(BaseModel):
    decision: DuplicateReviewStatus = Field(
        ...,
        description="Must be CONFIRMED_DUPLICATE or DISMISSED. Never auto-merged.",
    )
    notes: str | None = Field(default=None, max_length=1000)
