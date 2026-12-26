"""RescueTeam ORM model."""

from uuid import UUID, uuid4

from sqlalchemy import Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import GUID, Base, GeoPoint, PortableJSON
from app.models.base_mixins import TeamAvailabilityStatus, TimestampMixin


class RescueTeam(Base, TimestampMixin):
    __tablename__ = "rescue_teams"

    id: Mapped[UUID] = mapped_column(GUID(), primary_key=True, default=uuid4)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    leader_name: Mapped[str] = mapped_column(String(120), nullable=False)
    leader_user_id: Mapped[UUID | None] = mapped_column(
        GUID(),
        ForeignKey("users.id", ondelete="SET NULL"),
        nullable=True,
        unique=True,
    )
    contact_phone: Mapped[str] = mapped_column(String(32), nullable=False)
    contact_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    team_size: Mapped[int] = mapped_column(Integer, nullable=False, default=4)
    availability_status: Mapped[str] = mapped_column(
        String(24),
        nullable=False,
        default=TeamAvailabilityStatus.AVAILABLE.value,
        index=True,
    )
    current_latitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    current_longitude: Mapped[float | None] = mapped_column(Float, nullable=True)
    geom: Mapped[str | None] = mapped_column(GeoPoint(), nullable=True)
    base_location: Mapped[str | None] = mapped_column(String(255), nullable=True)
    equipment: Mapped[list[str] | None] = mapped_column(PortableJSON(), nullable=True)
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)

    leader_user = relationship("User", back_populates="rescue_team")
    assigned_incidents = relationship("Incident", back_populates="assigned_team")
    assignments = relationship("Assignment", back_populates="team")

    __table_args__ = (
        Index("ix_rescue_teams_geom_gist", "geom", postgresql_using="gist"),
    )
