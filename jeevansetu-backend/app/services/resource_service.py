"""Relief resource inventory and transaction-safe allocation service."""

from uuid import UUID

from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import make_wkt_point
from app.core.exceptions import BadRequestException, ConflictException, NotFoundException
from app.core.permissions import UserRole
from app.models.base_mixins import AllocationStatus
from app.models.resource import Resource, ResourceAllocation
from app.models.user import User
from app.schemas.resource import (
    ResourceAllocateRequest,
    ResourceCreateRequest,
    ResourceUpdateRequest,
)
from app.services.notification_service import log_audit_event
from app.utils.helpers import utc_now
from app.websocket.manager import ws_manager


async def create_resource(db: AsyncSession, payload: ResourceCreateRequest, actor: User) -> Resource:
    geom = None
    if payload.latitude is not None and payload.longitude is not None:
        geom = make_wkt_point(payload.latitude, payload.longitude)

    resource = Resource(
        name=payload.name.strip(),
        category=payload.category.value,
        unit=payload.unit.strip(),
        available_quantity=payload.available_quantity,
        reserved_quantity=payload.reserved_quantity,
        storage_location=payload.storage_location.strip(),
        latitude=payload.latitude,
        longitude=payload.longitude,
        geom=geom,
        notes=payload.notes,
    )
    db.add(resource)
    await db.flush()
    await log_audit_event(
        db,
        action="RESOURCE_CREATED",
        entity_type="resource",
        entity_id=resource.id,
        actor_id=actor.id,
        details={
            "name": resource.name,
            "category": resource.category,
            "available_quantity": resource.available_quantity,
        },
    )
    await db.commit()
    await db.refresh(resource)
    await _broadcast_resource_update(resource)
    return resource


async def list_resources(
    db: AsyncSession,
    category: str | None = None,
    available_only: bool = False,
) -> list[Resource]:
    stmt = select(Resource)
    if category:
        stmt = stmt.where(Resource.category == category)
    if available_only:
        stmt = stmt.where(Resource.available_quantity > 0)
    stmt = stmt.order_by(Resource.category.asc(), Resource.name.asc())
    return list((await db.execute(stmt)).scalars().all())


async def get_resource_by_id(db: AsyncSession, resource_id: UUID) -> Resource:
    res = (await db.execute(select(Resource).where(Resource.id == resource_id))).scalar_one_or_none()
    if res is None:
        raise NotFoundException("Resource not found")
    return res


async def update_resource(
    db: AsyncSession,
    resource_id: UUID,
    payload: ResourceUpdateRequest,
    actor: User,
) -> Resource:
    resource = await get_resource_by_id(db, resource_id)
    old_available = resource.available_quantity
    old_reserved = resource.reserved_quantity

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if field == "category" and value is not None:
            setattr(resource, field, value.value)
        else:
            setattr(resource, field, value)

    if resource.available_quantity < 0 or resource.reserved_quantity < 0:
        raise BadRequestException("Resource quantities cannot be negative")

    if resource.latitude is not None and resource.longitude is not None:
        resource.geom = make_wkt_point(resource.latitude, resource.longitude)

    await log_audit_event(
        db,
        action="RESOURCE_INVENTORY_UPDATED",
        entity_type="resource",
        entity_id=resource.id,
        actor_id=actor.id,
        details={
            "previous_available": old_available,
            "new_available": resource.available_quantity,
            "previous_reserved": old_reserved,
            "new_reserved": resource.reserved_quantity,
        },
    )
    await db.commit()
    await db.refresh(resource)
    await _broadcast_resource_update(resource)
    return resource


async def allocate_resource(
    db: AsyncSession,
    payload: ResourceAllocateRequest,
    actor: User,
) -> ResourceAllocation:
    """Atomically reserve relief inventory preventing negative balances."""
    # Atomic conditional update works safely on both PostgreSQL and SQLite
    exists = (
        await db.execute(select(Resource.id).where(Resource.id == payload.resource_id))
    ).scalar_one_or_none()
    if exists is None:
        raise NotFoundException("Resource not found")

    stmt = (
        update(Resource)
        .where(
            Resource.id == payload.resource_id,
            Resource.available_quantity >= payload.quantity,
        )
        .values(
            available_quantity=Resource.available_quantity - payload.quantity,
            reserved_quantity=Resource.reserved_quantity + payload.quantity,
            updated_at=utc_now(),
        )
    )
    result = await db.execute(stmt)
    if result.rowcount == 0:
        current = await get_resource_by_id(db, payload.resource_id)
        raise ConflictException(
            f"Insufficient inventory for '{current.name}'. "
            f"Requested: {payload.quantity}, Available: {current.available_quantity}.",
            code="INSUFFICIENT_INVENTORY",
        )

    allocation = ResourceAllocation(
        resource_id=payload.resource_id,
        incident_id=payload.incident_id,
        team_id=payload.team_id,
        allocated_by_id=actor.id,
        quantity=payload.quantity,
        status=AllocationStatus.RESERVED.value,
        notes=payload.notes,
        allocated_at=utc_now(),
    )
    db.add(allocation)
    await db.flush()

    await log_audit_event(
        db,
        action="RESOURCE_ALLOCATED",
        entity_type="resource_allocation",
        entity_id=allocation.id,
        actor_id=actor.id,
        details={
            "resource_id": str(payload.resource_id),
            "quantity": payload.quantity,
            "incident_id": str(payload.incident_id) if payload.incident_id else None,
            "team_id": str(payload.team_id) if payload.team_id else None,
        },
    )
    await db.commit()
    await db.refresh(allocation)

    updated_resource = await get_resource_by_id(db, payload.resource_id)
    await _broadcast_resource_update(updated_resource)
    return allocation


async def update_allocation_status(
    db: AsyncSession,
    allocation_id: UUID,
    new_status: AllocationStatus,
    actor: User,
    notes: str | None = None,
) -> ResourceAllocation:
    """Transition an allocation; releasing restores reserved quantity back to available."""
    alloc = (
        await db.execute(select(ResourceAllocation).where(ResourceAllocation.id == allocation_id))
    ).scalar_one_or_none()
    if alloc is None:
        raise NotFoundException("Resource allocation not found")

    prev = alloc.status
    if prev == AllocationStatus.RELEASED.value:
        raise BadRequestException("Released allocations cannot be modified")
    if prev == AllocationStatus.DELIVERED.value and new_status == AllocationStatus.RELEASED:
        raise BadRequestException("Delivered allocations cannot be released back to stock")

    if new_status == AllocationStatus.RELEASED:
        await db.execute(
            update(Resource)
            .where(Resource.id == alloc.resource_id, Resource.reserved_quantity >= alloc.quantity)
            .values(
                available_quantity=Resource.available_quantity + alloc.quantity,
                reserved_quantity=Resource.reserved_quantity - alloc.quantity,
                updated_at=utc_now(),
            )
        )
    elif new_status == AllocationStatus.DELIVERED and prev in {
        AllocationStatus.RESERVED.value,
        AllocationStatus.DISPATCHED.value,
    }:
        await db.execute(
            update(Resource)
            .where(Resource.id == alloc.resource_id, Resource.reserved_quantity >= alloc.quantity)
            .values(
                reserved_quantity=Resource.reserved_quantity - alloc.quantity,
                updated_at=utc_now(),
            )
        )

    alloc.status = new_status.value
    if notes:
        alloc.notes = notes

    await log_audit_event(
        db,
        action="RESOURCE_ALLOCATION_STATUS_UPDATED",
        entity_type="resource_allocation",
        entity_id=alloc.id,
        actor_id=actor.id,
        details={"previous_status": prev, "new_status": new_status.value},
    )
    await db.commit()
    await db.refresh(alloc)

    updated_resource = await get_resource_by_id(db, alloc.resource_id)
    await _broadcast_resource_update(updated_resource)
    return alloc


async def list_allocations(
    db: AsyncSession,
    resource_id: UUID | None = None,
    incident_id: UUID | None = None,
    team_id: UUID | None = None,
) -> list[ResourceAllocation]:
    stmt = select(ResourceAllocation)
    if resource_id:
        stmt = stmt.where(ResourceAllocation.resource_id == resource_id)
    if incident_id:
        stmt = stmt.where(ResourceAllocation.incident_id == incident_id)
    if team_id:
        stmt = stmt.where(ResourceAllocation.team_id == team_id)
    stmt = stmt.order_by(ResourceAllocation.allocated_at.desc())
    return list((await db.execute(stmt)).scalars().all())


async def _broadcast_resource_update(resource: Resource) -> None:
    await ws_manager.broadcast_event(
        event="RESOURCE_UPDATED",
        data={
            "resource_id": str(resource.id),
            "name": resource.name,
            "category": resource.category,
            "available_quantity": resource.available_quantity,
            "reserved_quantity": resource.reserved_quantity,
        },
        target_roles={UserRole.ADMIN, UserRole.RESCUE_TEAM},
    )
