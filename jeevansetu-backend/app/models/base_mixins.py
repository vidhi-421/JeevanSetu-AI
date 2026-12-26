"""Timestamp and domain enum mixins shared by ORM models."""

from datetime import datetime
from enum import StrEnum

from sqlalchemy import DateTime
from sqlalchemy.orm import Mapped, mapped_column

from app.utils.helpers import utc_now


class TimestampMixin:
    """UTC created_at and updated_at columns."""

    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        onupdate=utc_now,
        nullable=False,
    )


class IncidentStatus(StrEnum):
    REPORTED = "REPORTED"
    AI_PROCESSED = "AI_PROCESSED"
    REVIEW_REQUIRED = "REVIEW_REQUIRED"
    VERIFIED = "VERIFIED"
    ASSIGNED = "ASSIGNED"
    TEAM_ACKNOWLEDGED = "TEAM_ACKNOWLEDGED"
    IN_PROGRESS = "IN_PROGRESS"
    RESOLVED = "RESOLVED"
    REJECTED = "REJECTED"
    DUPLICATE = "DUPLICATE"
    CANCELLED = "CANCELLED"


class VerificationStatus(StrEnum):
    PENDING = "PENDING"
    VERIFIED = "VERIFIED"
    REJECTED = "REJECTED"


class AIProcessingStatus(StrEnum):
    PENDING = "PENDING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"


class PriorityLevel(StrEnum):
    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


class IncidentCategory(StrEnum):
    WATERLOGGING = "WATERLOGGING"
    RESIDENTIAL_FLOODING = "RESIDENTIAL_FLOODING"
    PEOPLE_TRAPPED = "PEOPLE_TRAPPED"
    MEDICAL_EMERGENCY = "MEDICAL_EMERGENCY"
    INFRASTRUCTURE_DAMAGE = "INFRASTRUCTURE_DAMAGE"
    EVACUATION_NEEDED = "EVACUATION_NEEDED"
    SUPPLY_SHORTAGE = "SUPPLY_SHORTAGE"
    OTHER = "OTHER"


class DuplicateReviewStatus(StrEnum):
    PENDING = "PENDING"
    CONFIRMED_DUPLICATE = "CONFIRMED_DUPLICATE"
    DISMISSED = "DISMISSED"


class TeamAvailabilityStatus(StrEnum):
    AVAILABLE = "AVAILABLE"
    BUSY = "BUSY"
    STANDBY = "STANDBY"
    OFFLINE = "OFFLINE"


class AssignmentStatus(StrEnum):
    ASSIGNED = "ASSIGNED"
    ACKNOWLEDGED = "ACKNOWLEDGED"
    EN_ROUTE = "EN_ROUTE"
    IN_PROGRESS = "IN_PROGRESS"
    COMPLETED = "COMPLETED"
    CANCELLED = "CANCELLED"


class ResourceCategory(StrEnum):
    DRINKING_WATER = "DRINKING_WATER"
    FOOD_SUPPLIES = "FOOD_SUPPLIES"
    MEDICAL_KITS = "MEDICAL_KITS"
    EMERGENCY_MEDICINES = "EMERGENCY_MEDICINES"
    RESCUE_EQUIPMENT = "RESCUE_EQUIPMENT"
    TEMPORARY_SHELTERS = "TEMPORARY_SHELTERS"


class AllocationStatus(StrEnum):
    RESERVED = "RESERVED"
    DISPATCHED = "DISPATCHED"
    DELIVERED = "DELIVERED"
    RELEASED = "RELEASED"


# Strict finite-state machine for incident lifecycle transitions
ALLOWED_INCIDENT_TRANSITIONS: dict[IncidentStatus, set[IncidentStatus]] = {
    IncidentStatus.REPORTED: {
        IncidentStatus.AI_PROCESSED,
        IncidentStatus.REVIEW_REQUIRED,
        IncidentStatus.VERIFIED,
        IncidentStatus.REJECTED,
        IncidentStatus.DUPLICATE,
        IncidentStatus.CANCELLED,
    },
    IncidentStatus.AI_PROCESSED: {
        IncidentStatus.REVIEW_REQUIRED,
        IncidentStatus.VERIFIED,
        IncidentStatus.REJECTED,
        IncidentStatus.DUPLICATE,
        IncidentStatus.CANCELLED,
    },
    IncidentStatus.REVIEW_REQUIRED: {
        IncidentStatus.VERIFIED,
        IncidentStatus.REJECTED,
        IncidentStatus.DUPLICATE,
        IncidentStatus.CANCELLED,
    },
    IncidentStatus.VERIFIED: {
        IncidentStatus.ASSIGNED,
        IncidentStatus.IN_PROGRESS,
        IncidentStatus.DUPLICATE,
        IncidentStatus.REJECTED,
        IncidentStatus.CANCELLED,
    },
    IncidentStatus.ASSIGNED: {
        IncidentStatus.TEAM_ACKNOWLEDGED,
        IncidentStatus.IN_PROGRESS,
        IncidentStatus.VERIFIED,
        IncidentStatus.CANCELLED,
    },
    IncidentStatus.TEAM_ACKNOWLEDGED: {
        IncidentStatus.IN_PROGRESS,
        IncidentStatus.RESOLVED,
        IncidentStatus.VERIFIED,
        IncidentStatus.CANCELLED,
    },
    IncidentStatus.IN_PROGRESS: {
        IncidentStatus.RESOLVED,
        IncidentStatus.CANCELLED,
    },
    IncidentStatus.RESOLVED: set(),
    IncidentStatus.REJECTED: {IncidentStatus.REVIEW_REQUIRED},
    IncidentStatus.DUPLICATE: {IncidentStatus.REVIEW_REQUIRED},
    IncidentStatus.CANCELLED: set(),
}
