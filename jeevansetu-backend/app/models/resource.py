"""Relief Resource and ResourceAllocation ORM models."""

from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import GUID, Base, GeoPoint
from app.models.base_mixins import AllocationStatus, ResourceCategory, TimestampMixin
from app.utils.helpers import utc_now


class Resource(Base, TimestampMixin):
    __tablename__ = "resources"

    id: Mapped[UUID] = mapped_column(GUID(), primary_key=True, default=uuid4)
    name: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    category: Mapped[str] = mapped_column(
        String(40),
        nullable=False,
        default=ResourceCategory.DRINKING_WATER.value,
        index=True,
    )
    unit: Mapped[str] = mapped_column(String(32), nullable=False, default="units")
    available_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    reserved_quantity: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    storage_location: Mapped[str] = mapped_column(String(255), nullable=False)
    latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    geom: Mapped[str | None] = mapped_column(GeoPoint(), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    allocations = relationship("ResourceAllocation", back_populates="resource")

    __table_args__ = (
        CheckConstraint("available_quantity >= 0", name="ck_resources_available_nonneg"),
        CheckConstraint("reserved_quantity >= 0", name="ck_resources_reserved_nonneg"),
        Index("ix_resources_geom_gist", "geom", postgresql_using="gist"),
    )


class ResourceAllocation(Base, TimestampMixin):
    __tablename__ = "resource_allocations"

    id: Mapped[UUID] = mapped_column(GUID(), primary_key=True, default=uuid4)
    resource_id: Mapped[UUID] = mapped_column(
        GUID(),
        ForeignKey("resources.id", ondelete="RESTRICT"),
        nullable=False,
        index=True,
    )
    incident_id: Mapped[UUID | None] = mapped_column(
        GUID(),
        ForeignKey("incidents.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    team_id: Mapped[UUID | None] = mapped_column(
        GUID(),
        ForeignKey("rescue_teams.id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    allocated_by_id: Mapped[UUID | None] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
    )
    quantity: Mapped[int] = mapped_column(Integer, nullable=False)
    status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default=AllocationStatus.RESERVED.value,
        index=True,
    )
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    allocated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=utc_now,
        nullable=False,
    )

    resource = relationship("Resource", back_populates="allocations")
    incident = relationship("Incident")
    team = relationship("RescueTeam")
    allocated_by = relationship("User")

    __table_args__ = (
        CheckConstraint("quantity > 0", name="ck_allocation_quantity_pos"),
    )
