"""Relief resource inventory and allocation endpoints."""

from uuid import UUID

from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import require_admin, require_admin_or_rescue
from app.core.database import get_db
from app.models.user import User
from app.schemas.resource import (
    ResourceAllocateRequest,
    ResourceAllocationResponse,
    ResourceAllocationStatusUpdateRequest,
    ResourceCreateRequest,
    ResourceResponse,
    ResourceUpdateRequest,
)
from app.services import resource_service

router = APIRouter(prefix="/resources", tags=["Relief Resources"])


@router.post(
    "",
    response_model=ResourceResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Add a new relief resource inventory item (Admin only)",
)
async def create_resource(
    payload: ResourceCreateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ResourceResponse:
    resource = await resource_service.create_resource(db, payload, admin)
    return ResourceResponse.model_validate(resource)


@router.get(
    "",
    response_model=list[ResourceResponse],
    summary="List relief resources with optional category/availability filters",
)
async def list_resources(
    category: str | None = Query(default=None),
    available_only: bool = Query(default=False),
    _user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> list[ResourceResponse]:
    items = await resource_service.list_resources(
        db, category=category, available_only=available_only
    )
    return [ResourceResponse.model_validate(r) for r in items]


@router.post(
    "/allocate",
    response_model=ResourceAllocationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Transaction-safely allocate relief resources (Admin only)",
)
async def allocate_resource(
    payload: ResourceAllocateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ResourceAllocationResponse:
    alloc = await resource_service.allocate_resource(db, payload, admin)
    return ResourceAllocationResponse.model_validate(alloc)


@router.get(
    "/allocations",
    response_model=list[ResourceAllocationResponse],
    summary="List relief resource allocations",
)
async def list_allocations(
    resource_id: UUID | None = Query(default=None),
    incident_id: UUID | None = Query(default=None),
    team_id: UUID | None = Query(default=None),
    _user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> list[ResourceAllocationResponse]:
    items = await resource_service.list_allocations(
        db, resource_id=resource_id, incident_id=incident_id, team_id=team_id
    )
    return [ResourceAllocationResponse.model_validate(a) for a in items]


@router.patch(
    "/allocations/{allocation_id}",
    response_model=ResourceAllocationResponse,
    summary="Update allocation status (DISPATCHED / DELIVERED / RELEASED) (Admin only)",
)
async def update_allocation_status(
    allocation_id: UUID,
    payload: ResourceAllocationStatusUpdateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ResourceAllocationResponse:
    alloc = await resource_service.update_allocation_status(
        db, allocation_id, payload.status, admin, notes=payload.notes
    )
    return ResourceAllocationResponse.model_validate(alloc)


@router.get(
    "/{resource_id}",
    response_model=ResourceResponse,
    summary="Get resource details",
)
async def get_resource(
    resource_id: UUID,
    _user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> ResourceResponse:
    resource = await resource_service.get_resource_by_id(db, resource_id)
    return ResourceResponse.model_validate(resource)


@router.patch(
    "/{resource_id}",
    response_model=ResourceResponse,
    summary="Update resource metadata or inventory quantities (Admin only)",
)
async def update_resource(
    resource_id: UUID,
    payload: ResourceUpdateRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ResourceResponse:
    resource = await resource_service.update_resource(db, resource_id, payload, admin)
    return ResourceResponse.model_validate(resource)
