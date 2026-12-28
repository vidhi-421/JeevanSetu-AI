"""Rescue assignment management endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import require_admin, require_admin_or_rescue
from app.core.database import get_db
from app.models.user import User
from app.schemas.assignment import (
    AssignmentAcknowledgeRequest,
    AssignmentCreateRequest,
    AssignmentResponse,
    AssignmentStatusUpdateRequest,
)
from app.services import assignment_service

router = APIRouter(prefix="/assignments", tags=["Assignments"])


@router.post(
    "",
    response_model=AssignmentResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Assign a rescue team to a verified incident (Admin only)",
)
async def create_assignment(
    payload: AssignmentCreateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> AssignmentResponse:
    assignment = await assignment_service.create_assignment(db, payload, admin)
    return AssignmentResponse.model_validate(assignment)


@router.get(
    "",
    response_model=list[AssignmentResponse],
    summary="List assignments (scoped to own team for RESCUE_TEAM role)",
)
async def list_assignments(
    team_id: UUID | None = Query(default=None),
    incident_id: UUID | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> list[AssignmentResponse]:
    items = await assignment_service.list_assignments(
        db=db,
        user=user,
        team_id=team_id,
        incident_id=incident_id,
        status=status_filter,
    )
    return [AssignmentResponse.model_validate(a) for a in items]


@router.get(
    "/{assignment_id}",
    response_model=AssignmentResponse,
    summary="Get assignment details",
)
async def get_assignment(
    assignment_id: UUID,
    user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> AssignmentResponse:
    assignment = await assignment_service.get_assignment_by_id(db, assignment_id, user)
    return AssignmentResponse.model_validate(assignment)


@router.patch(
    "/{assignment_id}/acknowledge",
    response_model=AssignmentResponse,
    summary="Acknowledge a rescue assignment",
)
async def acknowledge_assignment(
    assignment_id: UUID,
    payload: AssignmentAcknowledgeRequest,
    user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> AssignmentResponse:
    assignment = await assignment_service.acknowledge_assignment(
        db=db,
        assignment_id=assignment_id,
        user=user,
        notes=payload.notes,
    )
    return AssignmentResponse.model_validate(assignment)


@router.patch(
    "/{assignment_id}/status",
    response_model=AssignmentResponse,
    summary="Update assignment response progress, resource requests, or completion",
)
async def update_assignment_status(
    assignment_id: UUID,
    payload: AssignmentStatusUpdateRequest,
    user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> AssignmentResponse:
    assignment = await assignment_service.update_assignment_status(
        db=db,
        assignment_id=assignment_id,
        payload=payload,
        user=user,
    )
    return AssignmentResponse.model_validate(assignment)
