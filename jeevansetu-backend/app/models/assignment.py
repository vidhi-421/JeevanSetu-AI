"""Assignment ORM model linking verified incidents to rescue teams."""

from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import DateTime, ForeignKey, Index, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import GUID, Base
from app.models.base_mixins import AssignmentStatus, TimestampMixin
from app.utils.helpers import utc_now


class Assignment(Base, TimestampMixin):
    __tablename__ = "assignments"

    id: Mapped[UUID] = mapped_column(GUID(), primary_key=True, default=uuid4)
    incident_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("incidents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    team_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("rescue_teams.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    assigned_by_id: Mapped[UUID | None] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=AssignmentStatus.ASSIGNED.value,
        index=True,
    )
    instructions: Mapped[str | None] = mapped_column(Text, nullable=True)
    progress_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    resource_requests: Mapped[str | None] = mapped_column(Text, nullable=True)
    assigned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )
    acknowledged_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    incident = relationship("Incident", back_populates="assignments")
    team = relationship("RescueTeam", back_populates="assignments")
    assigned_by = relationship("User")

    __table_args__ = (
        Index("ix_assignments_team_status", "team_id", "status"),
    )
