"""Incident ORM model with PostGIS geography column and AI/priority metadata."""

from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import GUID, Base, GeoPoint, PortableJSON
from app.models.base_mixins import (
    AIProcessingStatus,
    IncidentCategory,
    IncidentStatus,
    TimestampMixin,
    VerificationStatus,
)
from app.utils.helpers import utc_now


class Incident(Base, TimestampMixin):
    __tablename__ = "incidents"

    id: Mapped[UUID] = mapped_column(GUID(), primary_key=True, default=uuid4)
    reporter_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )

    # Core report data
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    original_description: Mapped[str] = mapped_column(Text, nullable=False)
    original_language: Mapped[str] = mapped_column(String(16), nullable=False, default="en")
    translated_description: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    ai_extraction_data: Mapped[dict[str, Any] | None] = mapped_column(PortableJSON(), nullable=True)
    ai_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_processing_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=AIProcessingStatus.PENDING.value,
    )
    ai_processing_error: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_simulated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)

    # Structured flood attributes (nullable when unknown — never assume safety from null)
    category: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default=IncidentCategory.OTHER.value,
        index=True,
    )
    people_affected: Mapped[int | None] = mapped_column(Integer, nullable=True)
    people_trapped: Mapped[int | None] = mapped_column(Integer, nullable=True)
    injuries_reported: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    medical_assistance_required: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    vulnerable_groups: Mapped[list[str] | None] = mapped_column(PortableJSON(), nullable=True)
    missing_information: Mapped[list[str] | None] = mapped_column(PortableJSON(), nullable=True)

    # Private contact details (never exposed on public map APIs)
    contact_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    contact_phone: Mapped[str | None] = mapped_column(String(32), nullable=True)

    # Location (PostGIS GEOGRAPHY(POINT, 4326) + indexed lat/lon coordinates)
    latitude: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    longitude: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    geom: Mapped[str | None] = mapped_column(GeoPoint(), nullable=True)
    location_description: Mapped[str | None] = mapped_column(String(300), nullable=True)
    reported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
        index=True,
    )

    # Explainable priority recommendation vs. human-verified priority
    recommended_priority: Mapped[str | None] = mapped_column(String(16), nullable=True, index=True)
    priority_score: Mapped[int | None] = mapped_column(Integer, nullable=True)
    priority_explanation: Mapped[dict[str, Any] | None] = mapped_column(
        PortableJSON(), nullable=True
    )
    verified_priority: Mapped[str | None] = mapped_column(String(16), nullable=True, index=True)
    priority_override_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Verification & lifecycle
    verification_status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default=VerificationStatus.PENDING.value,
        index=True,
    )
    verified_by_id: Mapped[UUID | None] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    rejection_reason: Mapped[str | None] = mapped_column(Text, nullable=True)

    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=IncidentStatus.REPORTED.value,
        index=True,
    )
    assigned_team_id: Mapped[UUID | None] = mapped_column(
        GUID(),
        ForeignKey("rescue_teams.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    image_attachments: Mapped[list[dict[str, Any]] | None] = mapped_column(
        PortableJSON(), nullable=True
    )

    # Relationships
    reporter = relationship("User", back_populates="incidents", foreign_keys=[reporter_id])
    verified_by = relationship("User", foreign_keys=[verified_by_id])
    assigned_team = relationship("RescueTeam", back_populates="assigned_incidents")
    updates = relationship(
        "IncidentUpdate",
        back_populates="incident",
        cascade="all, delete-orphan",
        order_by="IncidentUpdate.created_at.desc()",
    )
    assignments = relationship(
        "Assignment",
        back_populates="incident",
        cascade="all, delete-orphan",
    )
    duplicate_candidates = relationship(
        "PotentialDuplicate",
        back_populates="incident",
        foreign_keys="PotentialDuplicate.incident_id",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        Index("ix_incidents_lat_lon", "latitude", "longitude"),
        Index("ix_incidents_status_priority", "status", "recommended_priority"),
        Index("ix_incidents_geom_gist", "geom", postgresql_using="gist"),
    )
