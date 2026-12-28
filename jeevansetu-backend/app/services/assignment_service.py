"""Rescue team and assignment management service."""

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import make_wkt_point
from app.core.exceptions import (
    BadRequestException,
    ConflictException,
    ForbiddenException,
    NotFoundException,
)
from app.core.permissions import UserRole
from app.models.assignment import Assignment
from app.models.base_mixins import AssignmentStatus, IncidentStatus, TeamAvailabilityStatus
from app.models.incident import Incident
from app.models.incident_update import IncidentUpdate
from app.models.rescue_team import RescueTeam
from app.models.user import User
from app.schemas.assignment import (
    AssignmentCreateRequest,
    AssignmentStatusUpdateRequest,
)
from app.schemas.team import (
    RescueTeamAvailabilityRequest,
    RescueTeamCreateRequest,
    RescueTeamUpdateRequest,
)
from app.services.notification_service import create_notification, log_audit_event, notify_admins
from app.utils.helpers import utc_now
from app.websocket.manager import ws_manager


async def create_team(db: AsyncSession, payload: RescueTeamCreateRequest, actor: User) -> RescueTeam:
    existing = await db.execute(select(RescueTeam).where(RescueTeam.name == payload.name.strip()))
    if existing.scalar_one_or_none() is not None:
        raise ConflictException("A rescue team with this name already exists")

    geom = None
    if payload.current_latitude is not None and payload.current_longitude is not None:
        geom = make_wkt_point(payload.current_latitude, payload.current_longitude)

    team = RescueTeam(
        name=payload.name.strip(),
        leader_name=payload.leader_name.strip(),
        leader_user_id=payload.leader_user_id,
        contact_phone=payload.contact_phone.strip(),
        contact_email=str(payload.contact_email) if payload.contact_email else None,
        team_size=payload.team_size,
        availability_status=payload.availability_status.value,
        current_latitude=payload.current_latitude,
        current_longitude=payload.current_longitude,
        geom=geom,
        base_location=payload.base_location,
        equipment=payload.equipment,
        notes=payload.notes,
    )
    db.add(team)
    await db.flush()
    await log_audit_event(
        db,
        action="RESCUE_TEAM_CREATED",
        entity_type="rescue_team",
        entity_id=team.id,
        actor_id=actor.id,
        details={"name": team.name, "team_size": team.team_size},
    )
    await db.commit()
    await db.refresh(team)
    return team


async def list_teams(
    db: AsyncSession,
    availability_status: str | None = None,
) -> list[RescueTeam]:
    stmt = select(RescueTeam)
    if availability_status:
        stmt = stmt.where(RescueTeam.availability_status == availability_status)
    stmt = stmt.order_by(RescueTeam.name.asc())
    return list((await db.execute(stmt)).scalars().all())


async def get_team_by_id(db: AsyncSession, team_id: UUID) -> RescueTeam:
    team = (await db.execute(select(RescueTeam).where(RescueTeam.id == team_id))).scalar_one_or_none()
    if team is None:
        raise NotFoundException("Rescue team not found")
    return team


async def update_team(
    db: AsyncSession,
    team_id: UUID,
    payload: RescueTeamUpdateRequest,
    actor: User,
) -> RescueTeam:
    team = await get_team_by_id(db, team_id)
    if actor.role == UserRole.RESCUE_TEAM.value and team.leader_user_id != actor.id:
        raise ForbiddenException("You can only update your own rescue team")

    data = payload.model_dump(exclude_unset=True)
    for field, value in data.items():
        if field == "contact_email" and value is not None:
            setattr(team, field, str(value))
        else:
            setattr(team, field, value)

    if team.current_latitude is not None and team.current_longitude is not None:
        team.geom = make_wkt_point(team.current_latitude, team.current_longitude)

    await db.commit()
    await db.refresh(team)
    return team


async def update_team_availability(
    db: AsyncSession,
    team_id: UUID,
    payload: RescueTeamAvailabilityRequest,
    actor: User,
) -> RescueTeam:
    team = await get_team_by_id(db, team_id)
    if actor.role == UserRole.RESCUE_TEAM.value and team.leader_user_id != actor.id:
        raise ForbiddenException("You can only update your own team's availability")

    team.availability_status = payload.availability_status.value
    if payload.current_latitude is not None:
        team.current_latitude = payload.current_latitude
    if payload.current_longitude is not None:
        team.current_longitude = payload.current_longitude
    if team.current_latitude is not None and team.current_longitude is not None:
        team.geom = make_wkt_point(team.current_latitude, team.current_longitude)

    await log_audit_event(
        db,
        action="TEAM_AVAILABILITY_UPDATED",
        entity_type="rescue_team",
        entity_id=team.id,
        actor_id=actor.id,
        details={"availability_status": team.availability_status},
    )
    await db.commit()
    await db.refresh(team)
    return team


async def create_assignment(
    db: AsyncSession,
    payload: AssignmentCreateRequest,
    admin: User,
) -> Assignment:
    """Assign a rescue team to a verified incident (human coordinator control only)."""
    incident = (
        await db.execute(select(Incident).where(Incident.id == payload.incident_id))
    ).scalar_one_or_none()
    if incident is None:
        raise NotFoundException("Incident not found")
    if incident.status not in {
        IncidentStatus.VERIFIED.value,
        IncidentStatus.ASSIGNED.value,
        IncidentStatus.TEAM_ACKNOWLEDGED.value,
    }:
        raise BadRequestException(
            f"Only VERIFIED incidents can be assigned to rescue teams (current status: {incident.status}). "
            "Human verification is required before dispatch."
        )

    team = await get_team_by_id(db, payload.team_id)
    if team.availability_status == TeamAvailabilityStatus.OFFLINE.value:
        raise BadRequestException("Cannot assign an OFFLINE rescue team")

    assignment = Assignment(
        incident_id=incident.id,
        team_id=team.id,
        assigned_by_id=admin.id,
        status=AssignmentStatus.ASSIGNED.value,
        instructions=payload.instructions,
        assigned_at=utc_now(),
    )
    db.add(assignment)

    prev_status = incident.status
    incident.assigned_team_id = team.id
    incident.status = IncidentStatus.ASSIGNED.value
    team.availability_status = TeamAvailabilityStatus.BUSY.value

    db.add(
        IncidentUpdate(
            incident_id=incident.id,
            previous_status=prev_status,
            new_status=IncidentStatus.ASSIGNED.value,
            updated_by_id=admin.id,
            remarks=f"Assigned to rescue team '{team.name}'.",
        )
    )
    await db.flush()

    await log_audit_event(
        db,
        action="TEAM_ASSIGNED",
        entity_type="assignment",
        entity_id=assignment.id,
        actor_id=admin.id,
        details={"incident_id": str(incident.id), "team_id": str(team.id)},
    )
    if team.leader_user_id:
        await create_notification(
            db=db,
            user_id=team.leader_user_id,
            event_type="TEAM_ASSIGNED",
            title="New Rescue Assignment",
            message=f"Team '{team.name}' has been assigned to incident '{incident.title}'.",
            related_incident_id=incident.id,
            payload={"assignment_id": str(assignment.id), "team_id": str(team.id)},
        )
    await create_notification(
        db=db,
        user_id=incident.reporter_id,
        event_type="TEAM_ASSIGNED",
        title="Rescue Team Assigned",
        message=f"Rescue team '{team.name}' has been assigned to your reported incident.",
        related_incident_id=incident.id,
    )
    await db.commit()
    await db.refresh(assignment)

    target_users = {incident.reporter_id}
    if team.leader_user_id:
        target_users.add(team.leader_user_id)
    await ws_manager.broadcast_event(
        event="TEAM_ASSIGNED",
        data={
            "assignment_id": str(assignment.id),
            "incident_id": str(incident.id),
            "team_id": str(team.id),
            "team_name": team.name,
            "status": assignment.status,
        },
        target_roles={UserRole.ADMIN},
        target_user_ids=target_users,
    )
    return assignment


async def list_assignments(
    db: AsyncSession,
    user: User,
    team_id: UUID | None = None,
    incident_id: UUID | None = None,
    status: str | None = None,
) -> list[Assignment]:
    stmt = select(Assignment)
    if user.role == UserRole.RESCUE_TEAM.value:
        own_team_id = (
            await db.execute(select(RescueTeam.id).where(RescueTeam.leader_user_id == user.id))
        ).scalar_one_or_none()
        if own_team_id is None:
            return []
        stmt = stmt.where(Assignment.team_id == own_team_id)
    elif team_id:
        stmt = stmt.where(Assignment.team_id == team_id)

    if incident_id:
        stmt = stmt.where(Assignment.incident_id == incident_id)
    if status:
        stmt = stmt.where(Assignment.status == status)

    stmt = stmt.order_by(Assignment.assigned_at.desc())
    return list((await db.execute(stmt)).scalars().all())


async def get_assignment_by_id(
    db: AsyncSession,
    assignment_id: UUID,
    user: User,
) -> Assignment:
    assignment = (
        await db.execute(select(Assignment).where(Assignment.id == assignment_id))
    ).scalar_one_or_none()
    if assignment is None:
        raise NotFoundException("Assignment not found")

    if user.role == UserRole.RESCUE_TEAM.value:
        team = await get_team_by_id(db, assignment.team_id)
        if team.leader_user_id != user.id:
            raise ForbiddenException("You can only view your own team's assignments")
    elif user.role == UserRole.CITIZEN.value:
        raise ForbiddenException("Citizens cannot access rescue team assignments directly")
    return assignment


async def acknowledge_assignment(
    db: AsyncSession,
    assignment_id: UUID,
    user: User,
    notes: str | None = None,
) -> Assignment:
    assignment = await get_assignment_by_id(db, assignment_id, user)
    if assignment.status not in {AssignmentStatus.ASSIGNED.value}:
        raise BadRequestException(f"Assignment cannot be acknowledged from status {assignment.status}")

    assignment.status = AssignmentStatus.ACKNOWLEDGED.value
    assignment.acknowledged_at = utc_now()
    if notes:
        assignment.progress_notes = notes

    incident = (
        await db.execute(select(Incident).where(Incident.id == assignment.incident_id))
    ).scalar_one_or_none()
    team = await get_team_by_id(db, assignment.team_id)

    if incident is not None:
        prev_status = incident.status
        incident.status = IncidentStatus.TEAM_ACKNOWLEDGED.value
        db.add(
            IncidentUpdate(
                incident_id=incident.id,
                previous_status=prev_status,
                new_status=IncidentStatus.TEAM_ACKNOWLEDGED.value,
                updated_by_id=user.id,
                remarks=notes or f"Assignment acknowledged by team '{team.name}'.",
            )
        )
        await notify_admins(
            db=db,
            event_type="TEAM_ACKNOWLEDGED",
            title="Rescue Assignment Acknowledged",
            message=f"Team '{team.name}' acknowledged assignment for '{incident.title}'.",
            related_incident_id=incident.id,
        )

    await log_audit_event(
        db,
        action="ASSIGNMENT_ACKNOWLEDGED",
        entity_type="assignment",
        entity_id=assignment.id,
        actor_id=user.id,
    )
    await db.commit()
    await db.refresh(assignment)

    target_users = {incident.reporter_id} if incident else set()
    await ws_manager.broadcast_event(
        event="TEAM_ACKNOWLEDGED",
        data={
            "assignment_id": str(assignment.id),
            "incident_id": str(assignment.incident_id),
            "team_id": str(assignment.team_id),
            "status": assignment.status,
            "acknowledged_at": assignment.acknowledged_at.isoformat() if assignment.acknowledged_at else None,
        },
        target_roles={UserRole.ADMIN},
        target_user_ids=target_users,
    )
    return assignment


async def update_assignment_status(
    db: AsyncSession,
    assignment_id: UUID,
    payload: AssignmentStatusUpdateRequest,
    user: User,
) -> Assignment:
    assignment = await get_assignment_by_id(db, assignment_id, user)
    assignment.status = payload.status.value
    if payload.progress_notes:
        assignment.progress_notes = payload.progress_notes
    if payload.resource_requests:
        assignment.resource_requests = payload.resource_requests

    incident = (
        await db.execute(select(Incident).where(Incident.id == assignment.incident_id))
    ).scalar_one_or_none()
    team = await get_team_by_id(db, assignment.team_id)

    if incident is not None:
        prev_status = incident.status
        if payload.status in {AssignmentStatus.EN_ROUTE, AssignmentStatus.IN_PROGRESS}:
            incident.status = IncidentStatus.IN_PROGRESS.value
        elif payload.status == AssignmentStatus.COMPLETED:
            assignment.completed_at = utc_now()
            incident.status = IncidentStatus.RESOLVED.value
            team.availability_status = TeamAvailabilityStatus.AVAILABLE.value
        elif payload.status == AssignmentStatus.CANCELLED:
            incident.status = IncidentStatus.VERIFIED.value
            incident.assigned_team_id = None
            team.availability_status = TeamAvailabilityStatus.AVAILABLE.value

        db.add(
            IncidentUpdate(
                incident_id=incident.id,
                previous_status=prev_status,
                new_status=incident.status,
                updated_by_id=user.id,
                remarks=payload.progress_notes or f"Assignment updated to {payload.status.value}.",
            )
        )
        await create_notification(
            db=db,
            user_id=incident.reporter_id,
            event_type="INCIDENT_STATUS_UPDATED",
            title="Rescue Progress Update",
            message=f"Team '{team.name}' updated '{incident.title}' to {incident.status}.",
            related_incident_id=incident.id,
        )

    await log_audit_event(
        db,
        action="ASSIGNMENT_STATUS_UPDATED",
        entity_type="assignment",
        entity_id=assignment.id,
        actor_id=user.id,
        details={
            "status": assignment.status,
            "resource_requests": payload.resource_requests,
        },
    )
    await db.commit()
    await db.refresh(assignment)

    target_users = {incident.reporter_id} if incident else set()
    await ws_manager.broadcast_event(
        event="INCIDENT_STATUS_UPDATED",
        data={
            "assignment_id": str(assignment.id),
            "incident_id": str(assignment.incident_id),
            "team_id": str(assignment.team_id),
            "assignment_status": assignment.status,
            "incident_status": incident.status if incident else None,
            "progress_notes": payload.progress_notes,
        },
        target_roles={UserRole.ADMIN},
        target_user_ids=target_users,
    )
    return assignment
