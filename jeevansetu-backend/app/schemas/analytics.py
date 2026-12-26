"""Analytics and notification schemas."""

from datetime import datetime
from typing import Any
from uuid import UUID

from pydantic import BaseModel

from app.schemas.common import ORMBase


class AnalyticsOverviewResponse(BaseModel):
    total_incidents: int
    pending_verification: int
    verified_incidents: int
    active_responses: int
    resolved_incidents: int
    rejected_or_duplicate: int
    total_people_affected_reported: int
    total_people_trapped_reported: int
    pending_duplicate_reviews: int
    total_rescue_teams: int
    available_rescue_teams: int
    total_resources: int


class IncidentAnalyticsResponse(BaseModel):
    by_status: dict[str, int]
    by_category: dict[str, int]
    by_ai_status: dict[str, int]
    by_verification_status: dict[str, int]
    simulated_count: int


class PriorityAnalyticsResponse(BaseModel):
    by_recommended_priority: dict[str, int]
    by_verified_priority: dict[str, int]
    override_count: int
    average_priority_score: float | None


class RescuePerformanceResponse(BaseModel):
    total_assignments: int
    completed_assignments: int
    active_assignments: int
    average_acknowledgement_minutes: float | None
    average_completion_minutes: float | None
    assignments_by_status: dict[str, int]
    teams_by_availability: dict[str, int]


class ResourceAnalyticsResponse(BaseModel):
    total_resource_items: int
    total_available_quantity: int
    total_reserved_quantity: int
    by_category: dict[str, dict[str, int]]
    allocations_by_status: dict[str, int]


class NotificationResponse(ORMBase):
    id: UUID
    user_id: UUID
    event_type: str
    title: str
    message: str
    related_incident_id: UUID | None
    payload: dict[str, Any] | None
    is_read: bool
    read_at: datetime | None
    created_at: datetime
