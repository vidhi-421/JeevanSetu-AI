"""Notification persistence, audit logging, and real-time WebSocket dispatch service."""

from typing import Any
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException
from app.core.permissions import UserRole
from app.models.notification import AuditLog, Notification
from app.models.user import User
from app.utils.helpers import utc_now
from app.websocket.manager import ws_manager


async def log_audit_event(
    db: AsyncSession,
    action: str,
    entity_type: str,
    entity_id: str | UUID | None = None,
    actor_id: UUID | None = None,
    details: dict[str, Any] | None = None,
    ip_address: str | None = None,
) -> AuditLog:
    """Persist an immutable audit log entry inside the caller's DB transaction."""
    entry = AuditLog(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=details,
        ip_address=ip_address,
    )
    db.add(entry)
    return entry


async def create_notification(
    db: AsyncSession,
    user_id: UUID,
    event_type: str,
    title: str,
    message: str,
    related_incident_id: UUID | None = None,
    payload: dict[str, Any] | None = None,
    push_realtime: bool = True,
) -> Notification:
    """Create a notification record and optionally push it over WebSocket."""
    notif = Notification(
        user_id=user_id,
        event_type=event_type,
        title=title,
        message=message,
        related_incident_id=related_incident_id,
        payload=payload,
    )
    db.add(notif)
    await db.flush()

    if push_realtime:
        await ws_manager.send_to_user(
            user_id=user_id,
            event="NEW_NOTIFICATION",
            data={
                "id": str(notif.id),
                "event_type": event_type,
                "title": title,
                "message": message,
                "related_incident_id": str(related_incident_id) if related_incident_id else None,
                "payload": payload,
                "created_at": notif.created_at.isoformat(),
            },
        )
    return notif


async def notify_admins(
    db: AsyncSession,
    event_type: str,
    title: str,
    message: str,
    related_incident_id: UUID | None = None,
    payload: dict[str, Any] | None = None,
) -> list[Notification]:
    """Notify all active ADMIN users."""
    result = await db.execute(
        select(User.id).where(User.role == UserRole.ADMIN.value, User.is_active.is_(True))
    )
    admin_ids = list(result.scalars().all())
    notifications: list[Notification] = []
    for admin_id in admin_ids:
        notif = await create_notification(
            db=db,
            user_id=admin_id,
            event_type=event_type,
            title=title,
            message=message,
            related_incident_id=related_incident_id,
            payload=payload,
        )
        notifications.append(notif)
    return notifications


async def list_user_notifications(
    db: AsyncSession,
    user_id: UUID,
    unread_only: bool = False,
    limit: int = 50,
) -> list[Notification]:
    stmt = select(Notification).where(Notification.user_id == user_id)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    stmt = stmt.order_by(Notification.created_at.desc()).limit(limit)
    result = await db.execute(stmt)
    return list(result.scalars().all())


async def mark_notification_read(
    db: AsyncSession,
    notification_id: UUID,
    user_id: UUID,
) -> Notification:
    result = await db.execute(
        select(Notification).where(
            Notification.id == notification_id,
            Notification.user_id == user_id,
        )
    )
    notif = result.scalar_one_or_none()
    if notif is None:
        raise NotFoundException("Notification not found")
    if not notif.is_read:
        notif.is_read = True
        notif.read_at = utc_now()
        await db.commit()
        await db.refresh(notif)
    return notif
