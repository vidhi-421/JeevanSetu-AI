"""Idempotency receipts for offline-synchronised submissions."""

from uuid import UUID, uuid4

from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import GUID, Base
from app.models.base_mixins import TimestampMixin


class SyncReceipt(Base, TimestampMixin):
    __tablename__ = "sync_receipts"

    id: Mapped[UUID] = mapped_column(GUID(), primary_key=True, default=uuid4)
    client_reference: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    user_id: Mapped[UUID] = mapped_column(GUID(), ForeignKey("users.id", ondelete="CASCADE"))
    incident_id: Mapped[UUID] = mapped_column(GUID(), ForeignKey("incidents.id", ondelete="CASCADE"))
