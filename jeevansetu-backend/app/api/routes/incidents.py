"""Emergency incident lifecycle with human verification and audit trail."""

from datetime import UTC, datetime
from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends, Header, Query
from sqlalchemy import or_, select

from app.api.deps import DB, CurrentUser, require_roles
from app.core.config import settings
from app.core.exceptions import (
    ForbiddenException,
    InvalidStatusTransitionException,
    NotFoundException,
)
from app.core.permissions import ADMIN_OR_RESCUE, UserRole, has_role
from app.core.rate_limit import limit_requests
from app.models import Incident, IncidentUpdate, PotentialDuplicate, SyncReceipt, User
from app.models.base_mixins import (
    ALLOWED_INCIDENT_TRANSITIONS,
    AIProcessingStatus,
    DuplicateReviewStatus,
    IncidentStatus,
    VerificationStatus,
)
from app.core.database import make_wkt_point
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
from app.services.audit import notify, notify_admins, record_audit
from app.services.duplicates import find_duplicates
from app.services.priority import score_incident
from app.utils.geospatial import build_geojson_feature, build_geojson_feature_collection

router = APIRouter(prefix="/incidents", tags=["incidents"])
admin_only = require_roles(UserRole.ADMIN)
report_limit = Depends(limit_requests("report", lambda: settings.RATE_LIMIT_REPORT_PER_MINUTE))


async def _get_visible(db: DB, incident_id: UUID, user: User) -> Incident:
    incident = await db.get(Incident, incident_id)
    if incident is None:
        raise NotFoundException("Incident not found")
    if user.role == UserRole.CITIZEN.value and incident.reporter_id != user.id:
        raise ForbiddenException()
    return incident


async def _transition(
    db: DB, incident: Incident, target: IncidentStatus, actor: User, remarks: str | None
) -> None:
    current = IncidentStatus(incident.status)
    if target != current and target not in ALLOWED_INCIDENT_TRANSITIONS[current]:
        raise InvalidStatusTransitionException(current.value, target.value)
    db.add(
        IncidentUpdate(
            incident_id=incident.id,
            previous_status=current.value,
            new_status=target.value,
            updated_by_id=actor.id,
            remarks=remarks,
        )
    )
    incident.status = target.value
    await record_audit(
        db, actor.id, "incident.status", "incident", incident.id,
        {"from": current.value, "to": target.value},
    )


@router.post("", response_model=IncidentResponse, status_code=201, dependencies=[report_limit])
async def create_incident(
    payload: IncidentCreateRequest,
    db: DB,
    user: CurrentUser,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key", max_length=80),
) -> Incident:
    if idempotency_key:
        receipt = await db.scalar(
            select(SyncReceipt).where(SyncReceipt.client_reference == idempotency_key)
        )
        if receipt and receipt.user_id == user.id:
            existing = await db.get(Incident, receipt.incident_id)
            if existing:
                return existing
    score, level, explanation = score_incident(
        payload.category.value,
        payload.people_affected,
        payload.people_trapped,
        payload.injuries_reported,
        payload.medical_assistance_required,
        payload.vulnerable_groups,
    )
    incident = Incident(
        reporter_id=user.id,
        title=payload.title,
        original_description=payload.description,
        original_language=payload.language,
        category=payload.category.value,
        people_affected=payload.people_affected,
        people_trapped=payload.people_trapped,
        injuries_reported=payload.injuries_reported,
        medical_assistance_required=payload.medical_assistance_required,
        vulnerable_groups=payload.vulnerable_groups,
        contact_name=payload.contact_name,
        contact_phone=payload.contact_phone,
        latitude=payload.latitude,
        longitude=payload.longitude,
        geom=make_wkt_point(payload.latitude, payload.longitude),
        location_description=payload.location_description,
        reported_at=payload.reported_at or datetime.now(UTC),
        recommended_priority=level,
        priority_score=score,
        priority_explanation=explanation,
        ai_processing_status=AIProcessingStatus.SKIPPED.value,
        status=IncidentStatus.REPORTED.value,
    )
    db.add(incident)
    await db.flush()
    db.add(IncidentUpdate(incident_id=incident.id, new_status=incident.status, updated_by_id=user.id,
                          remarks="Report received by backend"))
    if idempotency_key:
        db.add(SyncReceipt(client_reference=idempotency_key, user_id=user.id, incident_id=incident.id))
    duplicates = await find_duplicates(db, incident)
    await record_audit(db, user.id, "incident.create", "incident", incident.id,
                       {"recommended_priority": level, "duplicates": duplicates})
    await notify_admins(db, "INCIDENT_CREATED", f"New {level} incident",
                        incident.title, incident.id)
    await db.commit()
    await db.refresh(incident)
    return incident


@router.get("", response_model=list[IncidentResponse])
async def list_incidents(
    db: DB,
    user: CurrentUser,
    status: IncidentStatus | None = None,
    priority: str | None = None,
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=100, le=500),
) -> list[Incident]:
    query = select(Incident).order_by(Incident.reported_at.desc()).limit(limit)
    if user.role == UserRole.CITIZEN.value:
        query = query.where(Incident.reporter_id == user.id)
    if status:
        query = query.where(Incident.status == status.value)
    if priority:
        query = query.where(
            or_(Incident.verified_priority == priority, Incident.recommended_priority == priority)
        )
    if q:
        like = f"%{q}%"
        query = query.where(or_(Incident.title.ilike(like), Incident.location_description.ilike(like)))
    return list((await db.scalars(query)).all())


@router.get("/map", tags=["map"])
async def incidents_map(db: DB) -> dict[str, Any]:
    """Public GeoJSON feed: no reporter identity or contact details."""
    rows = (
        await db.scalars(
            select(Incident).where(
                Incident.status.notin_(
                    [IncidentStatus.REJECTED.value, IncidentStatus.DUPLICATE.value,
                     IncidentStatus.CANCELLED.value]
                )
            )
        )
    ).all()
    return build_geojson_feature_collection(
        [
            build_geojson_feature(
                str(i.id), round(i.latitude, 4), round(i.longitude, 4),
                {
                    "title": i.title,
                    "category": i.category,
                    "status": i.status,
                    "priority": i.verified_priority or i.recommended_priority,
                    "verified": i.verification_status == VerificationStatus.VERIFIED.value,
                },
            )
            for i in rows
        ]
    )


@router.get("/{incident_id}", response_model=IncidentResponse)
async def get_incident(incident_id: UUID, db: DB, user: CurrentUser) -> Incident:
    return await _get_visible(db, incident_id, user)


@router.patch("/{incident_id}", response_model=IncidentResponse)
async def update_incident(
    incident_id: UUID, payload: IncidentUpdateRequest, db: DB, user: CurrentUser
) -> Incident:
    incident = await _get_visible(db, incident_id, user)
    if user.role == UserRole.CITIZEN.value and incident.status != IncidentStatus.REPORTED.value:
        raise ForbiddenException("Reports can only be edited before review")
    data = payload.model_dump(exclude_unset=True)
    if "description" in data:
        incident.original_description = data.pop("description")
    for key, value in data.items():
        setattr(incident, key, value.value if hasattr(value, "value") else value)
    await record_audit(db, user.id, "incident.update", "incident", incident.id, {"fields": list(data)})
    await db.commit()
    await db.refresh(incident)
    return incident


@router.get("/{incident_id}/history", response_model=list[IncidentUpdateHistoryResponse])
async def incident_history(incident_id: UUID, db: DB, user: CurrentUser) -> list[IncidentUpdate]:
    await _get_visible(db, incident_id, user)
    rows = await db.scalars(
        select(IncidentUpdate).where(IncidentUpdate.incident_id == incident_id)
        .order_by(IncidentUpdate.created_at)
    )
    return list(rows.all())


@router.post("/{incident_id}/verify", response_model=IncidentResponse)
async def verify_incident(
    incident_id: UUID, payload: IncidentVerifyRequest, db: DB, admin: User = Depends(admin_only)
) -> Incident:
    incident = await _get_visible(db, incident_id, admin)
    await _transition(db, incident, IncidentStatus.VERIFIED, admin, payload.remarks)
    incident.verification_status = VerificationStatus.VERIFIED.value
    incident.verified_by_id = admin.id
    incident.verified_at = datetime.now(UTC)
    incident.verified_priority = (
        payload.verified_priority.value if payload.verified_priority else incident.recommended_priority
    )
    if payload.override_reason:
        incident.priority_override_reason = payload.override_reason
    await notify(db, incident.reporter_id, "INCIDENT_VERIFIED", "Your report was verified",
                 incident.title, incident.id)
    await db.commit()
    await db.refresh(incident)
    return incident


@router.post("/{incident_id}/reject", response_model=IncidentResponse)
async def reject_incident(
    incident_id: UUID, payload: IncidentRejectRequest, db: DB, admin: User = Depends(admin_only)
) -> Incident:
    incident = await _get_visible(db, incident_id, admin)
    await _transition(db, incident, IncidentStatus.REJECTED, admin, payload.reason)
    incident.verification_status = VerificationStatus.REJECTED.value
    incident.rejection_reason = payload.reason
    await db.commit()
    await db.refresh(incident)
    return incident


@router.post("/{incident_id}/status", response_model=IncidentResponse)
async def update_status(
    incident_id: UUID, payload: IncidentStatusUpdateRequest, db: DB, user: CurrentUser
) -> Incident:
    if not has_role(user.role, ADMIN_OR_RESCUE):
        raise ForbiddenException()
    incident = await _get_visible(db, incident_id, user)
    await _transition(db, incident, payload.status, user, payload.remarks)
    await db.commit()
    await db.refresh(incident)
    return incident


@router.post("/{incident_id}/priority", response_model=IncidentResponse)
async def override_priority(
    incident_id: UUID, payload: IncidentPriorityOverrideRequest, db: DB,
    admin: User = Depends(admin_only),
) -> Incident:
    incident = await _get_visible(db, incident_id, admin)
    incident.verified_priority = payload.verified_priority.value
    incident.priority_override_reason = payload.reason
    await record_audit(db, admin.id, "incident.priority_override", "incident", incident.id,
                       {"priority": payload.verified_priority.value, "reason": payload.reason})
    await db.commit()
    await db.refresh(incident)
    return incident


@router.get("/{incident_id}/duplicates", response_model=list[PotentialDuplicateResponse])
async def incident_duplicates(
    incident_id: UUID, db: DB, _: User = Depends(admin_only)
) -> list[PotentialDuplicate]:
    rows = await db.scalars(
        select(PotentialDuplicate).where(
            or_(PotentialDuplicate.incident_id == incident_id,
                PotentialDuplicate.candidate_incident_id == incident_id)
        )
    )
    return list(rows.all())


duplicates_router = APIRouter(prefix="/duplicates", tags=["incident-fusion"])


@duplicates_router.get("", response_model=list[PotentialDuplicateResponse])
async def list_duplicates(
    db: DB, _: User = Depends(admin_only), review_status: DuplicateReviewStatus | None = None
) -> list[PotentialDuplicate]:
    query = select(PotentialDuplicate).order_by(PotentialDuplicate.combined_score.desc())
    if review_status:
        query = query.where(PotentialDuplicate.review_status == review_status.value)
    return list((await db.scalars(query)).all())


@duplicates_router.post("/{duplicate_id}/review", response_model=PotentialDuplicateResponse)
async def review_duplicate(
    duplicate_id: UUID, payload: DuplicateReviewRequest, db: DB, admin: User = Depends(admin_only)
) -> PotentialDuplicate:
    dup = await db.get(PotentialDuplicate, duplicate_id)
    if dup is None:
        raise NotFoundException("Duplicate candidate not found")
    if payload.decision == DuplicateReviewStatus.PENDING:
        raise InvalidStatusTransitionException(dup.review_status, payload.decision.value)
    dup.review_status = payload.decision.value
    dup.reviewed_by_id = admin.id
    dup.reviewed_at = datetime.now(UTC)
    dup.review_notes = payload.notes
    if payload.decision == DuplicateReviewStatus.CONFIRMED_DUPLICATE:
        newer = await db.get(Incident, dup.incident_id)
        if newer and IncidentStatus.DUPLICATE in ALLOWED_INCIDENT_TRANSITIONS[IncidentStatus(newer.status)]:
            # Original evidence is retained; the newer report is only marked as duplicate.
            await _transition(db, newer, IncidentStatus.DUPLICATE, admin,
                              f"Linked to {dup.candidate_incident_id}")
    await record_audit(db, admin.id, "duplicate.review", "potential_duplicate", dup.id,
                       {"decision": payload.decision.value})
    await db.commit()
    await db.refresh(dup)
    return dup
