"""PotentialDuplicate ORM model storing candidate duplicate pairs for human review."""

from datetime import datetime
from typing import Any
from uuid import UUID, uuid4

from sqlalchemy import DateTime, Float, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import GUID, Base, PortableJSON
from app.models.base_mixins import DuplicateReviewStatus, TimestampMixin


class PotentialDuplicate(Base, TimestampMixin):
    __tablename__ = "potential_duplicates"

    id: Mapped[UUID] = mapped_column(GUID(), primary_key=True, default=uuid4)
    incident_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("incidents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    candidate_incident_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("incidents.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    distance_meters: Mapped[float] = mapped_column(Float, nullable=False)
    time_diff_minutes: Mapped[float] = mapped_column(Float, nullable=False)
    text_similarity: Mapped[float] = mapped_column(Float, nullable=False)
    combined_score: Mapped[float] = mapped_column(Float, nullable=False, index=True)
    similarity_method: Mapped[str] = mapped_column(String(64), nullable=False, default="tfidf_hybrid")
    evidence: Mapped[dict[str, Any] | None] = mapped_column(PortableJSON(), nullable=True)

    review_status: Mapped[str] = mapped_column(
        String(32),
        nullable=False,
        default=DuplicateReviewStatus.PENDING.value,
        index=True,
    )
    reviewed_by_id: Mapped[UUID | None] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    review_notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    incident = relationship(
        "Incident",
        foreign_keys=[incident_id],
        back_populates="duplicate_candidates",
    )
    candidate_incident = relationship("Incident", foreign_keys=[candidate_incident_id])
    reviewed_by = relationship("User")

    __table_args__ = (
        UniqueConstraint("incident_id", "candidate_incident_id", name="uq_duplicate_pair"),
        Index("ix_duplicates_status_score", "review_status", "combined_score"),
    )
