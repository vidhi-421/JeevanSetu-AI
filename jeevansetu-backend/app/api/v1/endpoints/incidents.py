"""Incident management, verification, lifecycle, uploads, and duplicate review endpoints."""

from datetime import datetime
from pathlib import Path
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, File, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_user, require_admin
from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import NotFoundException
from app.core.rate_limit import limit_requests
from app.models.user import User
from app.schemas.common import PaginatedResponse, PaginationMeta
from app.schemas.incident import (
    DuplicateReviewRequest,
    IncidentCreateRequest,
    IncidentPriorityOverrideRequest,
    IncidentRejectRequest,
    IncidentResponse,
    IncidentStatusUpdateRequest,
    IncidentUpdateHistoryResponse,
    IncidentUpdateRequest,
    IncidentVerifyRequest,
    PotentialDuplicateResponse,
)
from app.services import duplicate_service, incident_service
from app.utils.helpers import build_pagination_meta

router = APIRouter(prefix="/incidents", tags=["Incidents"])
duplicates_router = APIRouter(prefix="/duplicates", tags=["Duplicate Detection"])

report_rate_limit = limit_requests("report", lambda: settings.RATE_LIMIT_REPORT_PER_MINUTE)


@router.post(
    "",
    response_model=IncidentResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(report_rate_limit)],
    summary="Submit a new flood emergency incident report",
)
async def create_incident(
    payload: IncidentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> IncidentResponse:
    incident = await incident_service.create_incident(db=db, payload=payload, reporter=current_user)
    return IncidentResponse.model_validate(incident)


@router.get(
    "",
    response_model=PaginatedResponse[IncidentResponse],
    summary="List incidents scoped by role with filtering, sorting, and pagination",
)
async def list_incidents(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    status_filter: str | None = Query(default=None, alias="status"),
    priority: str | None = Query(default=None),
    category: str | None = Query(default=None),
    verification_status: str | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    search: str | None = Query(default=None, max_length=200),
    sort_by: str = Query(default="reported_at", pattern="^(reported_at|created_at|priority_score|status)$"),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PaginatedResponse[IncidentResponse]:
    items, total = await incident_service.list_incidents(
        db=db,
        user=current_user,
        page=page,
        page_size=page_size,
        status=status_filter,
        priority=priority,
        category=category,
        verification_status=verification_status,
        date_from=date_from,
        date_to=date_to,
        search=search,
        sort_by=sort_by,
        sort_order=sort_order,
    )
    meta = build_pagination_meta(page=page, page_size=page_size, total=total)
    return PaginatedResponse(
        items=[IncidentResponse.model_validate(i) for i in items],
        pagination=PaginationMeta(**meta),
    )


@router.get(
    "/nearby",
    summary="Find nearby incidents within a given radius (Admin only)",
)
async def nearby_incidents(
    latitude: float = Query(..., ge=-90.0, le=90.0),
    longitude: float = Query(..., ge=-180.0, le=180.0),
    radius_meters: float = Query(default=5000.0, gt=0, le=100000),
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[dict[str, Any]]:
    pairs = await incident_service.get_nearby_incidents(db, latitude, longitude, radius_meters)
    return [
        {
            "distance_meters": dist,
            "incident": IncidentResponse.model_validate(inc).model_dump(mode="json"),
        }
        for inc, dist in pairs
    ]


@router.get(
    "/{incident_id}",
    response_model=IncidentResponse,
    summary="Get a single incident (role/ownership checked)",
)
async def get_incident(
    incident_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> IncidentResponse:
    incident = await incident_service.get_incident_by_id(db, incident_id, current_user)
    return IncidentResponse.model_validate(incident)


@router.patch(
    "/{incident_id}",
    response_model=IncidentResponse,
    summary="Update permitted incident fields",
)
async def update_incident(
    incident_id: UUID,
    payload: IncidentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> IncidentResponse:
    incident = await incident_service.update_incident(db, incident_id, payload, current_user)
    return IncidentResponse.model_validate(incident)


@router.post(
    "/{incident_id}/verify",
    response_model=IncidentResponse,
    summary="Verify an incident report (Admin only)",
)
async def verify_incident(
    incident_id: UUID,
    payload: IncidentVerifyRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> IncidentResponse:
    incident = await incident_service.verify_incident(db, incident_id, payload, admin)
    return IncidentResponse.model_validate(incident)


@router.post(
    "/{incident_id}/reject",
    response_model=IncidentResponse,
    summary="Reject an incident report with reason (Admin only)",
)
async def reject_incident(
    incident_id: UUID,
    payload: IncidentRejectRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> IncidentResponse:
    incident = await incident_service.reject_incident(db, incident_id, payload.reason, admin)
    return IncidentResponse.model_validate(incident)


@router.patch(
    "/{incident_id}/priority",
    response_model=IncidentResponse,
    summary="Override AI priority recommendation (Admin only)",
)
async def override_priority(
    incident_id: UUID,
    payload: IncidentPriorityOverrideRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> IncidentResponse:
    incident = await incident_service.override_incident_priority(db, incident_id, payload, admin)
    return IncidentResponse.model_validate(incident)


@router.patch(
    "/{incident_id}/status",
    response_model=IncidentResponse,
    summary="Transition incident status with lifecycle validation",
)
async def update_incident_status(
    incident_id: UUID,
    payload: IncidentStatusUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> IncidentResponse:
    incident = await incident_service.transition_incident_status(
        db=db,
        incident_id=incident_id,
        new_status=payload.status,
        actor=current_user,
        remarks=payload.remarks,
    )
    return IncidentResponse.model_validate(incident)


@router.get(
    "/{incident_id}/history",
    response_model=list[IncidentUpdateHistoryResponse],
    summary="Get complete status change history for an incident",
)
async def get_history(
    incident_id: UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[IncidentUpdateHistoryResponse]:
    entries = await incident_service.get_incident_history(db, incident_id, current_user)
    return [IncidentUpdateHistoryResponse.model_validate(e) for e in entries]


@router.get(
    "/{incident_id}/duplicates",
    response_model=list[PotentialDuplicateResponse],
    summary="Get potential duplicate candidates for an incident (Admin only)",
)
async def get_incident_duplicates(
    incident_id: UUID,
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[PotentialDuplicateResponse]:
    pairs = await duplicate_service.list_incident_duplicates(db, incident_id)
    return [PotentialDuplicateResponse.model_validate(p) for p in pairs]


@router.post(
    "/{incident_id}/attachments",
    status_code=status.HTTP_201_CREATED,
    summary="Upload a validated flood photo attachment (JPEG/PNG/WebP)",
)
async def upload_attachment(
    incident_id: UUID,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    return await incident_service.save_incident_image(db, incident_id, file, current_user)


@router.get(
    "/{incident_id}/attachments/{filename}",
    summary="Download an incident image attachment (authorized users only)",
)
async def download_attachment(
    incident_id: UUID,
    filename: str,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> FileResponse:
    incident = await incident_service.get_incident_by_id(db, incident_id, current_user)
    safe_filename = Path(filename).name
    allowed_names = {a.get("filename") for a in (incident.image_attachments or [])}
    if safe_filename not in allowed_names:
        raise NotFoundException("Attachment not found for this incident")
    file_path = settings.upload_path / safe_filename
    if not file_path.is_file():
        raise NotFoundException("Attachment file missing from storage")
    return FileResponse(path=str(file_path))


# --- Duplicate Detection Router ---

@duplicates_router.post(
    "/check/{incident_id}",
    response_model=list[PotentialDuplicateResponse],
    summary="Run duplicate detection for an incident (Admin only)",
)
async def run_duplicate_check(
    incident_id: UUID,
    radius_meters: float | None = Query(default=None, gt=0, le=50000),
    time_window_hours: float | None = Query(default=None, gt=0, le=720),
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[PotentialDuplicateResponse]:
    pairs = await duplicate_service.detect_potential_duplicates(
        db=db,
        incident_id=incident_id,
        radius_meters=radius_meters,
        time_window_hours=time_window_hours,
    )
    return [PotentialDuplicateResponse.model_validate(p) for p in pairs]


@duplicates_router.get(
    "/pending",
    response_model=list[PotentialDuplicateResponse],
    summary="List pending potential duplicate pairs awaiting human review (Admin only)",
)
async def get_pending_duplicates(
    limit: int = Query(default=100, ge=1, le=500),
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> list[PotentialDuplicateResponse]:
    pairs = await duplicate_service.list_pending_duplicates(db, limit=limit)
    return [PotentialDuplicateResponse.model_validate(p) for p in pairs]


@duplicates_router.post(
    "/{duplicate_id}/review",
    response_model=PotentialDuplicateResponse,
    summary="Confirm or dismiss a duplicate candidate (Admin only; never auto-merged)",
)
async def review_duplicate(
    duplicate_id: UUID,
    payload: DuplicateReviewRequest,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> PotentialDuplicateResponse:
    pair = await duplicate_service.review_duplicate_candidate(
        db=db,
        duplicate_id=duplicate_id,
        decision=payload.decision,
        reviewer=admin,
        notes=payload.notes,
    )
    return PotentialDuplicateResponse.model_validate(pair)
