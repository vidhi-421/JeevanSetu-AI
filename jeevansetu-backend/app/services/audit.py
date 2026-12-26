"""Audit log and in-app notification helpers."""

from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.permissions import UserRole
from app.models import AuditLog, Notification, User


async def record_audit(
    db: AsyncSession,
    actor_id: UUID | None,
    action: str,
    entity_type: str,
    entity_id: Any = None,
    details: dict[str, Any] | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=str(entity_id) if entity_id is not None else None,
            details=details,
        )
    )


async def notify(
    db: AsyncSession,
    user_id: UUID,
    event_type: str,
    title: str,
    message: str,
    related_incident_id: UUID | None = None,
) -> None:
    db.add(
        Notification(
            user_id=user_id,
            event_type=event_type,
            title=title,
            message=message,
            related_incident_id=related_incident_id,
        )
    )


async def notify_admins(
    db: AsyncSession,
    event_type: str,
    title: str,
    message: str,
    related_incident_id: UUID | None = None,
) -> None:
    admins = (await db.scalars(select(User.id).where(User.role == UserRole.ADMIN.value))).all()
    for admin_id in admins:
        await notify(db, admin_id, event_type, title, message, related_incident_id)
