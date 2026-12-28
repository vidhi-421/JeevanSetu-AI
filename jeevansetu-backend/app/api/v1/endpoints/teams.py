"""Rescue team management endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import require_admin, require_admin_or_rescue
from app.core.database import get_db
from app.models.user import User
from app.schemas.team import (
    RescueTeamAvailabilityRequest,
    RescueTeamCreateRequest,
    RescueTeamResponse,
    RescueTeamUpdateRequest,
)
from app.services import assignment_service

router = APIRouter(prefix="/teams", tags=["Rescue Teams"])


@router.post(
    "",
    response_model=RescueTeamResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new rescue team (Admin only)",
)
async def create_team(
    payload: RescueTeamCreateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> RescueTeamResponse:
    team = await assignment_service.create_team(db, payload, admin)
    return RescueTeamResponse.model_validate(team)


@router.get(
    "",
    response_model=list[RescueTeamResponse],
    summary="List rescue teams with optional availability filter",
)
async def list_teams(
    availability_status: str | None = Query(default=None),
    _user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> list[RescueTeamResponse]:
    teams = await assignment_service.list_teams(db, availability_status=availability_status)
    return [RescueTeamResponse.model_validate(t) for t in teams]


@router.get(
    "/{team_id}",
    response_model=RescueTeamResponse,
    summary="Get rescue team details",
)
async def get_team(
    team_id: UUID,
    _user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> RescueTeamResponse:
    team = await assignment_service.get_team_by_id(db, team_id)
    return RescueTeamResponse.model_validate(team)


@router.patch(
    "/{team_id}",
    response_model=RescueTeamResponse,
    summary="Update rescue team details",
)
async def update_team(
    team_id: UUID,
    payload: RescueTeamUpdateRequest,
    user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> RescueTeamResponse:
    team = await assignment_service.update_team(db, team_id, payload, user)
    return RescueTeamResponse.model_validate(team)


@router.patch(
    "/{team_id}/availability",
    response_model=RescueTeamResponse,
    summary="Update rescue team availability status and coordinates",
)
async def update_team_availability(
    team_id: UUID,
    payload: RescueTeamAvailabilityRequest,
    user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> RescueTeamResponse:
    team = await assignment_service.update_team_availability(db, team_id, payload, user)
    return RescueTeamResponse.model_validate(team)
