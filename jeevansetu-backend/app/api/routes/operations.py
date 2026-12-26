"""Rescue teams, assignments, resources, shelters and notifications."""

from datetime import UTC, datetime
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select, update

from app.api.deps import DB, CurrentUser, require_roles
from app.core.database import make_wkt_point
from app.core.exceptions import BadRequestException, ConflictException, ForbiddenException, NotFoundException
from app.core.permissions import UserRole
from app.models import (
    Assignment,
    Incident,
    IncidentUpdate,
    Notification,
    ReliefShelter,
    RescueTeam,
    Resource,
    ResourceAllocation,
    User,
)
from app.models.base_mixins import (
    AllocationStatus,
    AssignmentStatus,
    IncidentStatus,
    TeamAvailabilityStatus,
    VerificationStatus,
)
from app.schemas.analytics import NotificationResponse
from app.schemas.assignment import (
    AssignmentCreateRequest,
    AssignmentResponse,
    AssignmentStatusUpdateRequest,
)
from app.schemas.common import MessageResponse, ORMBase
from app.schemas.resource import (
    ResourceAllocateRequest,
    ResourceAllocationResponse,
    ResourceAllocationStatusUpdateRequest,
    ResourceCreateRequest,
    ResourceResponse,
    ResourceUpdateRequest,
)
from app.schemas.team import (
    RescueTeamAvailabilityRequest,
    RescueTeamCreateRequest,
    RescueTeamResponse,
    RescueTeamUpdateRequest,
)
from app.services.audit import notify, notify_admins, record_audit

admin_only = require_roles(UserRole.ADMIN)
admin_or_rescue = require_roles(UserRole.ADMIN, UserRole.RESCUE_TEAM)

teams = APIRouter(prefix="/teams", tags=["rescue-teams"])
assignments = APIRouter(prefix="/assignments", tags=["assignments"])
resources = APIRouter(prefix="/resources", tags=["resources"])
shelters = APIRouter(prefix="/shelters", tags=["shelters"])
notifications = APIRouter(prefix="/notifications", tags=["notifications"])


# ----------------------------- Teams -----------------------------
@teams.get("", response_model=list[RescueTeamResponse])
async def list_teams(db: DB, _: User = Depends(admin_or_rescue)) -> list[RescueTeam]:
    return list((await db.scalars(select(RescueTeam).order_by(RescueTeam.name))).all())


@teams.post("", response_model=RescueTeamResponse, status_code=201)
async def create_team(payload: RescueTeamCreateRequest, db: DB, admin: User = Depends(admin_only)) -> RescueTeam:
    if await db.scalar(select(RescueTeam).where(RescueTeam.name == payload.name)):
        raise ConflictException("A team with this name already exists")
    team = RescueTeam(**payload.model_dump())
    team.availability_status = payload.availability_status.value
    if team.current_latitude is not None and team.current_longitude is not None:
        team.geom = make_wkt_point(team.current_latitude, team.current_longitude)
    db.add(team)
    await db.flush()
    await record_audit(db, admin.id, "team.create", "rescue_team", team.id)
    await db.commit()
    await db.refresh(team)
    return team


@teams.patch("/{team_id}", response_model=RescueTeamResponse)
async def update_team(team_id: UUID, payload: RescueTeamUpdateRequest, db: DB,
                      admin: User = Depends(admin_only)) -> RescueTeam:
    team = await db.get(RescueTeam, team_id)
    if team is None:
        raise NotFoundException("Team not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(team, key, value)
    await record_audit(db, admin.id, "team.update", "rescue_team", team.id)
    await db.commit()
    await db.refresh(team)
    return team


@teams.post("/{team_id}/availability", response_model=RescueTeamResponse)
async def set_availability(team_id: UUID, payload: RescueTeamAvailabilityRequest, db: DB,
                           user: User = Depends(admin_or_rescue)) -> RescueTeam:
    team = await db.get(RescueTeam, team_id)
    if team is None:
        raise NotFoundException("Team not found")
    if user.role == UserRole.RESCUE_TEAM.value and team.leader_user_id != user.id:
        raise ForbiddenException("You can only update your own team")
    team.availability_status = payload.availability_status.value
    if payload.current_latitude is not None and payload.current_longitude is not None:
        team.current_latitude = payload.current_latitude
        team.current_longitude = payload.current_longitude
        team.geom = make_wkt_point(payload.current_latitude, payload.current_longitude)
    await record_audit(db, user.id, "team.availability", "rescue_team", team.id,
                       {"status": team.availability_status})
    await db.commit()
    await db.refresh(team)
    return team


# --------------------------- Assignments ---------------------------
@assignments.get("", response_model=list[AssignmentResponse])
async def list_assignments(db: DB, user: User = Depends(admin_or_rescue)) -> list[Assignment]:
    query = select(Assignment).order_by(Assignment.assigned_at.desc())
    if user.role == UserRole.RESCUE_TEAM.value:
        query = query.join(RescueTeam).where(RescueTeam.leader_user_id == user.id)
    return list((await db.scalars(query)).all())


@assignments.post("", response_model=AssignmentResponse, status_code=201)
async def create_assignment(payload: AssignmentCreateRequest, db: DB,
                            admin: User = Depends(admin_only)) -> Assignment:
    incident = await db.get(Incident, payload.incident_id)
    team = await db.get(RescueTeam, payload.team_id)
    if incident is None or team is None:
        raise NotFoundException("Incident or team not found")
    if incident.verification_status != VerificationStatus.VERIFIED.value:
        raise BadRequestException("Incident must be human-verified before dispatch",
                                  code="VERIFICATION_REQUIRED")
    if team.availability_status == TeamAvailabilityStatus.OFFLINE.value:
        raise BadRequestException("Team is offline", code="TEAM_UNAVAILABLE")
    assignment = Assignment(incident_id=incident.id, team_id=team.id, assigned_by_id=admin.id,
                            instructions=payload.instructions)
    db.add(assignment)
    db.add(IncidentUpdate(incident_id=incident.id, previous_status=incident.status,
                          new_status=IncidentStatus.ASSIGNED.value, updated_by_id=admin.id,
                          remarks=f"Assigned to {team.name}"))
    incident.status = IncidentStatus.ASSIGNED.value
    incident.assigned_team_id = team.id
    team.availability_status = TeamAvailabilityStatus.BUSY.value
    await db.flush()
    await record_audit(db, admin.id, "assignment.create", "assignment", assignment.id,
                       {"incident": str(incident.id), "team": str(team.id)})
    if team.leader_user_id:
        await notify(db, team.leader_user_id, "MISSION_ASSIGNED", "New mission assigned",
                     incident.title, incident.id)
    await notify(db, incident.reporter_id, "TEAM_ASSIGNED", "A rescue team was assigned",
                 "Your verified report has been assigned to a response team.", incident.id)
    await db.commit()
    await db.refresh(assignment)
    return assignment


_ASSIGNMENT_TO_INCIDENT = {
    AssignmentStatus.ACKNOWLEDGED: IncidentStatus.TEAM_ACKNOWLEDGED,
    AssignmentStatus.EN_ROUTE: IncidentStatus.TEAM_ACKNOWLEDGED,
    AssignmentStatus.IN_PROGRESS: IncidentStatus.IN_PROGRESS,
}


@assignments.post("/{assignment_id}/status", response_model=AssignmentResponse)
async def update_assignment(assignment_id: UUID, payload: AssignmentStatusUpdateRequest, db: DB,
                            user: User = Depends(admin_or_rescue)) -> Assignment:
    assignment = await db.get(Assignment, assignment_id)
    if assignment is None:
        raise NotFoundException("Assignment not found")
    team = await db.get(RescueTeam, assignment.team_id)
    incident = await db.get(Incident, assignment.incident_id)
    if user.role == UserRole.RESCUE_TEAM.value and (team is None or team.leader_user_id != user.id):
        raise ForbiddenException()
    now = datetime.now(UTC)
    assignment.status = payload.status.value
    if payload.progress_notes:
        assignment.progress_notes = payload.progress_notes
    if payload.resource_requests:
        assignment.resource_requests = payload.resource_requests
    if payload.status == AssignmentStatus.ACKNOWLEDGED:
        assignment.acknowledged_at = now
    target = _ASSIGNMENT_TO_INCIDENT.get(payload.status)
    if payload.status == AssignmentStatus.COMPLETED:
        assignment.completed_at = now
        if team:
            team.availability_status = TeamAvailabilityStatus.AVAILABLE.value
        # Incident resolution still requires explicit admin confirmation.
        await notify_admins(db, "MISSION_COMPLETED", "Mission completed — confirm resolution",
                            incident.title if incident else "", assignment.incident_id)
    if payload.status == AssignmentStatus.CANCELLED and team:
        team.availability_status = TeamAvailabilityStatus.AVAILABLE.value
    if incident and target and incident.status != target.value:
        db.add(IncidentUpdate(incident_id=incident.id, previous_status=incident.status,
                              new_status=target.value, updated_by_id=user.id,
                              remarks=payload.progress_notes))
        incident.status = target.value
    await record_audit(db, user.id, "assignment.status", "assignment", assignment.id,
                       {"status": payload.status.value})
    await db.commit()
    await db.refresh(assignment)
    return assignment


# ---------------------------- Resources ----------------------------
@resources.get("", response_model=list[ResourceResponse])
async def list_resources(db: DB, _: User = Depends(admin_or_rescue)) -> list[Resource]:
    return list((await db.scalars(select(Resource).order_by(Resource.category, Resource.name))).all())


@resources.post("", response_model=ResourceResponse, status_code=201)
async def create_resource(payload: ResourceCreateRequest, db: DB, admin: User = Depends(admin_only)) -> Resource:
    resource = Resource(**payload.model_dump())
    resource.category = payload.category.value
    db.add(resource)
    await db.flush()
    await record_audit(db, admin.id, "resource.create", "resource", resource.id)
    await db.commit()
    await db.refresh(resource)
    return resource


@resources.patch("/{resource_id}", response_model=ResourceResponse)
async def update_resource(resource_id: UUID, payload: ResourceUpdateRequest, db: DB,
                          admin: User = Depends(admin_only)) -> Resource:
    resource = await db.get(Resource, resource_id)
    if resource is None:
        raise NotFoundException("Resource not found")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(resource, key, value.value if hasattr(value, "value") else value)
    await record_audit(db, admin.id, "resource.update", "resource", resource.id)
    await db.commit()
    await db.refresh(resource)
    return resource


@resources.get("/allocations", response_model=list[ResourceAllocationResponse])
async def list_allocations(db: DB, _: User = Depends(admin_or_rescue)) -> list[ResourceAllocation]:
    rows = await db.scalars(select(ResourceAllocation).order_by(ResourceAllocation.allocated_at.desc()))
    return list(rows.all())


@resources.post("/allocations", response_model=ResourceAllocationResponse, status_code=201)
async def allocate(payload: ResourceAllocateRequest, db: DB, admin: User = Depends(admin_only)) -> ResourceAllocation:
    # Atomic conditional decrement prevents over-allocation under concurrency.
    result = await db.execute(
        update(Resource)
        .where(Resource.id == payload.resource_id, Resource.available_quantity >= payload.quantity)
        .values(available_quantity=Resource.available_quantity - payload.quantity,
                reserved_quantity=Resource.reserved_quantity + payload.quantity)
    )
    if result.rowcount == 0:
        raise ConflictException("Insufficient available quantity", code="INSUFFICIENT_STOCK")
    allocation = ResourceAllocation(**payload.model_dump(), allocated_by_id=admin.id)
    db.add(allocation)
    await db.flush()
    await record_audit(db, admin.id, "resource.allocate", "resource_allocation", allocation.id,
                       {"quantity": payload.quantity})
    await db.commit()
    await db.refresh(allocation)
    return allocation


@resources.post("/allocations/{allocation_id}/status", response_model=ResourceAllocationResponse)
async def allocation_status(allocation_id: UUID, payload: ResourceAllocationStatusUpdateRequest,
                            db: DB, admin: User = Depends(admin_only)) -> ResourceAllocation:
    allocation = await db.get(ResourceAllocation, allocation_id)
    if allocation is None:
        raise NotFoundException("Allocation not found")
    if allocation.status == AllocationStatus.RELEASED.value:
        raise BadRequestException("Allocation already released")
    resource = await db.get(Resource, allocation.resource_id)
    if payload.status == AllocationStatus.RELEASED and resource:
        resource.available_quantity += allocation.quantity
        resource.reserved_quantity = max(0, resource.reserved_quantity - allocation.quantity)
    elif payload.status == AllocationStatus.DELIVERED and resource:
        resource.reserved_quantity = max(0, resource.reserved_quantity - allocation.quantity)
    allocation.status = payload.status.value
    if payload.notes:
        allocation.notes = payload.notes
    await record_audit(db, admin.id, "resource.allocation_status", "resource_allocation",
                       allocation.id, {"status": payload.status.value})
    await db.commit()
    await db.refresh(allocation)
    return allocation


# ----------------------------- Shelters -----------------------------
class ShelterResponse(ORMBase):
    id: UUID
    name: str
    address: str
    district: str | None
    state: str | None
    latitude: float
    longitude: float
    capacity: int
    occupancy: int
    facilities: str | None
    contact_phone: str | None
    status: str
    is_verified: bool


class ShelterUpsert(BaseModel):
    name: str = Field(..., min_length=2, max_length=160)
    address: str = Field(..., min_length=2, max_length=255)
    district: str | None = None
    state: str | None = None
    latitude: float = Field(..., ge=-90, le=90)
    longitude: float = Field(..., ge=-180, le=180)
    capacity: int = Field(..., ge=0)
    occupancy: int = Field(default=0, ge=0)
    facilities: str | None = None
    contact_phone: str | None = None
    status: str = Field(default="OPEN", pattern="^(OPEN|FULL|CLOSED)$")
    is_verified: bool = False


@shelters.get("", response_model=list[ShelterResponse])
async def list_shelters(db: DB) -> list[ReliefShelter]:
    return list((await db.scalars(select(ReliefShelter).order_by(ReliefShelter.name))).all())


@shelters.post("", response_model=ShelterResponse, status_code=201)
async def create_shelter(payload: ShelterUpsert, db: DB, admin: User = Depends(admin_only)) -> ReliefShelter:
    if payload.occupancy > payload.capacity:
        raise BadRequestException("Occupancy cannot exceed capacity")
    shelter = ReliefShelter(**payload.model_dump())
    db.add(shelter)
    await db.flush()
    await record_audit(db, admin.id, "shelter.create", "relief_shelter", shelter.id)
    await db.commit()
    await db.refresh(shelter)
    return shelter


@shelters.put("/{shelter_id}", response_model=ShelterResponse)
async def update_shelter(shelter_id: UUID, payload: ShelterUpsert, db: DB,
                         admin: User = Depends(admin_only)) -> ReliefShelter:
    shelter = await db.get(ReliefShelter, shelter_id)
    if shelter is None:
        raise NotFoundException("Shelter not found")
    if payload.occupancy > payload.capacity:
        raise BadRequestException("Occupancy cannot exceed capacity")
    for key, value in payload.model_dump().items():
        setattr(shelter, key, value)
    await record_audit(db, admin.id, "shelter.update", "relief_shelter", shelter.id)
    await db.commit()
    await db.refresh(shelter)
    return shelter


# --------------------------- Notifications ---------------------------
@notifications.get("", response_model=list[NotificationResponse])
async def my_notifications(db: DB, user: CurrentUser) -> list[Notification]:
    rows = await db.scalars(select(Notification).where(Notification.user_id == user.id)
                            .order_by(Notification.created_at.desc()).limit(100))
    return list(rows.all())


@notifications.post("/read-all", response_model=MessageResponse)
async def read_all(db: DB, user: CurrentUser) -> MessageResponse:
    await db.execute(update(Notification).where(Notification.user_id == user.id, Notification.is_read.is_(False))
                     .values(is_read=True, read_at=datetime.now(UTC)))
    await db.commit()
    return MessageResponse(message="All notifications marked as read")


@notifications.post("/{notification_id}/read", response_model=NotificationResponse)
async def read_one(notification_id: UUID, db: DB, user: CurrentUser) -> Notification:
    item = await db.get(Notification, notification_id)
    if item is None or item.user_id != user.id:
        raise NotFoundException("Notification not found")
    item.is_read = True
    item.read_at = datetime.now(UTC)
    await db.commit()
    await db.refresh(item)
    return item
