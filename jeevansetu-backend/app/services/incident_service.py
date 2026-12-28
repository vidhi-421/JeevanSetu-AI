"""Incident management, status lifecycle validation, AI orchestration, and file upload service."""

import logging
from datetime import datetime
from typing import Any
from uuid import UUID

from fastapi import UploadFile
from sqlalchemy import Select, and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import make_wkt_point
from app.core.exceptions import (
    AIServiceException,
    BadRequestException,
    ForbiddenException,
    InvalidStatusTransitionException,
    NotFoundException,
)
from app.core.permissions import UserRole
from app.models.base_mixins import (
    ALLOWED_INCIDENT_TRANSITIONS,
    AIProcessingStatus,
    IncidentCategory,
    IncidentStatus,
    PriorityLevel,
    VerificationStatus,
)
from app.models.incident import Incident
from app.models.incident_update import IncidentUpdate
from app.models.rescue_team import RescueTeam
from app.models.user import User
from app.schemas.ai import AIProcessIncidentResponse
from app.schemas.incident import (
    IncidentCreateRequest,
    IncidentPriorityOverrideRequest,
    IncidentUpdateRequest,
    IncidentVerifyRequest,
)
from app.services.duplicate_service import detect_potential_duplicates
from app.services.extraction_service import extract_incident_info, summarize_incident
from app.services.notification_service import create_notification, log_audit_event, notify_admins
from app.services.priority_service import calculate_priority_recommendation
from app.services.translation_service import translate_text
from app.utils.geospatial import haversine_distance_meters
from app.utils.helpers import utc_now
from app.utils.validators import content_type_to_ext, sanitize_filename
from app.websocket.manager import ws_manager

logger = logging.getLogger("jeevansetu.incidents")


def _record_status_history(
    db: AsyncSession,
    incident_id: UUID,
    previous_status: str | None,
    new_status: str,
    updated_by_id: UUID | None,
    remarks: str | None = None,
) -> IncidentUpdate:
    entry = IncidentUpdate(
        incident_id=incident_id,
        previous_status=previous_status,
        new_status=new_status,
        updated_by_id=updated_by_id,
        remarks=remarks,
    )
    db.add(entry)
    return entry


def validate_status_transition(current: str, target: IncidentStatus) -> None:
    try:
        current_enum = IncidentStatus(current)
    except ValueError as exc:
        raise InvalidStatusTransitionException(current, target.value) from exc
    if target == current_enum:
        return
    allowed = ALLOWED_INCIDENT_TRANSITIONS.get(current_enum, set())
    if target not in allowed:
        raise InvalidStatusTransitionException(current_enum.value, target.value)


def _map_ai_category(raw_type: str, fallback: IncidentCategory) -> str:
    if fallback != IncidentCategory.OTHER:
        return fallback.value
    lowered = (raw_type or "").lower()
    if "trap" in lowered:
        return IncidentCategory.PEOPLE_TRAPPED.value
    if "medical" in lowered:
        return IncidentCategory.MEDICAL_EMERGENCY.value
    if "waterlog" in lowered:
        return IncidentCategory.WATERLOGGING.value
    if "evac" in lowered:
        return IncidentCategory.EVACUATION_NEEDED.value
    if "infra" in lowered or "road" in lowered or "bridge" in lowered:
        return IncidentCategory.INFRASTRUCTURE_DAMAGE.value
    if "supply" in lowered or "food" in lowered or "water" in lowered:
        return IncidentCategory.SUPPLY_SHORTAGE.value
    if "flood" in lowered:
        return IncidentCategory.RESIDENTIAL_FLOODING.value
    return fallback.value


async def _apply_ai_and_priority(
    db: AsyncSession,
    incident: Incident,
    actor_id: UUID | None = None,
    run_duplicates: bool = True,
) -> AIProcessIncidentResponse:
    """Run Gemini extraction, summarization, translation, priority scoring, and duplicate check.

    CRITICAL: Never lets an AI outage delete or block the emergency report.
    """
    provider = "fallback_manual_review"
    extraction_result = None
    summary_text = None
    error_message: str | None = None

    try:
        # Optional translation to English if citizen reported in Hindi/Tamil
        if incident.original_language in {"hi", "ta"} and not incident.translated_description:
            try:
                tr = await translate_text(
                    incident.original_description,
                    source_language=incident.original_language,
                    target_language="en",
                )
                incident.translated_description = tr.translated_text
            except AIServiceException as tr_exc:
                logger.warning("Translation skipped for incident %s: %s", incident.id, tr_exc.message)

        text_for_ai = incident.translated_description or incident.original_description
        ext_resp = await extract_incident_info(text_for_ai, language="en")
        extraction_result = ext_resp.extraction
        provider = ext_resp.provider

        incident.ai_extraction_data = extraction_result.model_dump()
        incident.ai_confidence = extraction_result.confidence
        incident.ai_processing_status = AIProcessingStatus.COMPLETED.value
        incident.ai_processing_error = None
        incident.missing_information = extraction_result.missing_information

        # Populate only fields not explicitly provided by the reporter
        if incident.people_affected is None and extraction_result.people_affected is not None:
            incident.people_affected = extraction_result.people_affected
        if incident.people_trapped is None and extraction_result.people_trapped is not None:
            incident.people_trapped = extraction_result.people_trapped
        if incident.injuries_reported is None and extraction_result.injuries_reported is not None:
            incident.injuries_reported = extraction_result.injuries_reported
        if (
            incident.medical_assistance_required is None
            and extraction_result.medical_assistance_required is not None
        ):
            incident.medical_assistance_required = extraction_result.medical_assistance_required
        if not incident.vulnerable_groups and extraction_result.vulnerable_groups:
            incident.vulnerable_groups = extraction_result.vulnerable_groups
        incident.category = _map_ai_category(
            extraction_result.incident_type, IncidentCategory(incident.category)
        )

        # Generate concise coordinator summary
        try:
            sum_resp = await summarize_incident(text_for_ai, verified_facts=None, language="en")
            incident.ai_summary = sum_resp.summary
            summary_text = sum_resp.summary
        except AIServiceException:
            incident.ai_summary = extraction_result.situation_summary
            summary_text = extraction_result.situation_summary

        prev_status = incident.status
        if prev_status == IncidentStatus.REPORTED.value:
            incident.status = IncidentStatus.AI_PROCESSED.value
            _record_status_history(
                db,
                incident.id,
                prev_status,
                incident.status,
                actor_id,
                remarks="Structured information extracted by Google Gemini AI (unverified).",
            )
    except AIServiceException as exc:
        error_message = exc.message
        incident.ai_processing_status = AIProcessingStatus.FAILED.value
        incident.ai_processing_error = exc.message
        prev_status = incident.status
        if prev_status == IncidentStatus.REPORTED.value:
            incident.status = IncidentStatus.REVIEW_REQUIRED.value
            _record_status_history(
                db,
                incident.id,
                prev_status,
                incident.status,
                actor_id,
                remarks=f"AI processing unavailable ({exc.code}); routed directly for manual human review.",
            )

    # Always run deterministic explainable priority engine regardless of AI availability
    priority_res = calculate_priority_recommendation(
        description=incident.translated_description or incident.original_description,
        people_trapped=incident.people_trapped,
        people_affected=incident.people_affected,
        injuries_reported=incident.injuries_reported,
        medical_assistance_required=incident.medical_assistance_required,
        vulnerable_groups=incident.vulnerable_groups,
    )
    incident.recommended_priority = priority_res.recommended_priority.value
    incident.priority_score = priority_res.score
    incident.priority_explanation = priority_res.explanation

    await db.commit()
    await db.refresh(incident)

    dup_count = 0
    if run_duplicates:
        try:
            duplicates = await detect_potential_duplicates(db, incident.id)
            dup_count = len(duplicates)
        except Exception as exc:
            logger.warning("Duplicate check failed for incident %s: %s", incident.id, exc)

    return AIProcessIncidentResponse(
        incident_id=incident.id,
        ai_processing_status=incident.ai_processing_status,
        extraction=extraction_result,
        summary=summary_text or incident.ai_summary,
        recommended_priority=incident.recommended_priority,
        priority_score=incident.priority_score,
        potential_duplicates_found=dup_count,
        error_message=error_message,
        provider=provider,
    )


async def create_incident(
    db: AsyncSession,
    payload: IncidentCreateRequest,
    reporter: User,
) -> Incident:
    """Create a new citizen flood emergency report and trigger AI + priority + duplicate checks."""
    incident = Incident(
        reporter_id=reporter.id,
        title=payload.title.strip(),
        original_description=payload.description.strip(),
        original_language=payload.language,
        category=payload.category.value,
        people_affected=payload.people_affected,
        people_trapped=payload.people_trapped,
        injuries_reported=payload.injuries_reported,
        medical_assistance_required=payload.medical_assistance_required,
        vulnerable_groups=payload.vulnerable_groups,
        contact_name=(payload.contact_name or reporter.full_name).strip(),
        contact_phone=payload.contact_phone or reporter.phone,
        latitude=payload.latitude,
        longitude=payload.longitude,
        geom=make_wkt_point(payload.latitude, payload.longitude),
        location_description=payload.location_description.strip() if payload.location_description else None,
        reported_at=payload.reported_at or utc_now(),
        ai_processing_status=AIProcessingStatus.PENDING.value
        if payload.run_ai_processing
        else AIProcessingStatus.SKIPPED.value,
        verification_status=VerificationStatus.PENDING.value,
        status=IncidentStatus.REPORTED.value,
    )
    db.add(incident)
    await db.flush()

    _record_status_history(
        db,
        incident.id,
        previous_status=None,
        new_status=IncidentStatus.REPORTED.value,
        updated_by_id=reporter.id,
        remarks="Flood incident report submitted.",
    )

    # Calculate initial deterministic priority immediately
    initial_priority = calculate_priority_recommendation(
        description=incident.original_description,
        people_trapped=incident.people_trapped,
        people_affected=incident.people_affected,
        injuries_reported=incident.injuries_reported,
        medical_assistance_required=incident.medical_assistance_required,
        vulnerable_groups=incident.vulnerable_groups,
    )
    incident.recommended_priority = initial_priority.recommended_priority.value
    incident.priority_score = initial_priority.score
    incident.priority_explanation = initial_priority.explanation

    await log_audit_event(
        db,
        action="INCIDENT_CREATED",
        entity_type="incident",
        entity_id=incident.id,
        actor_id=reporter.id,
        details={"category": incident.category, "recommended_priority": incident.recommended_priority},
    )
    await notify_admins(
        db=db,
        event_type="NEW_INCIDENT",
        title="New Flood Incident Reported",
        message=f"'{incident.title}' reported (recommended priority: {incident.recommended_priority}).",
        related_incident_id=incident.id,
        payload={
            "incident_id": str(incident.id),
            "recommended_priority": incident.recommended_priority,
            "status": incident.status,
        },
    )
    await db.commit()
    await db.refresh(incident)

    if payload.run_ai_processing:
        await _apply_ai_and_priority(db, incident, actor_id=reporter.id, run_duplicates=True)
    else:
        try:
            await detect_potential_duplicates(db, incident.id)
        except Exception as exc:
            logger.warning("Duplicate check failed for %s: %s", incident.id, exc)

    await ws_manager.broadcast_event(
        event="NEW_INCIDENT",
        data={
            "incident_id": str(incident.id),
            "title": incident.title,
            "category": incident.category,
            "status": incident.status,
            "recommended_priority": incident.recommended_priority,
            "priority_score": incident.priority_score,
            "latitude": incident.latitude,
            "longitude": incident.longitude,
            "ai_processing_status": incident.ai_processing_status,
        },
        target_roles={UserRole.ADMIN},
        target_user_ids={reporter.id},
    )
    return incident


async def process_incident_with_ai(
    db: AsyncSession,
    incident_id: UUID,
    actor: User,
) -> AIProcessIncidentResponse:
    """Re-run Gemini AI extraction, priority scoring, and duplicate detection for an incident."""
    incident = await get_incident_by_id(db, incident_id, actor)
    return await _apply_ai_and_priority(db, incident, actor_id=actor.id, run_duplicates=True)


async def _get_rescue_team_id_for_user(db: AsyncSession, user_id: UUID) -> UUID | None:
    res = await db.execute(select(RescueTeam.id).where(RescueTeam.leader_user_id == user_id))
    return res.scalar_one_or_none()


def _apply_incident_filters(
    stmt: Select[Any],
    status: str | None = None,
    priority: str | None = None,
    category: str | None = None,
    verification_status: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    search: str | None = None,
) -> Select[Any]:
    conditions = []
    if status:
        conditions.append(Incident.status == status)
    if priority:
        conditions.append(
            or_(Incident.verified_priority == priority, Incident.recommended_priority == priority)
        )
    if category:
        conditions.append(Incident.category == category)
    if verification_status:
        conditions.append(Incident.verification_status == verification_status)
    if date_from:
        conditions.append(Incident.reported_at >= date_from)
    if date_to:
        conditions.append(Incident.reported_at <= date_to)
    if search:
        pattern = f"%{search.strip()}%"
        conditions.append(
            or_(
                Incident.title.ilike(pattern),
                Incident.original_description.ilike(pattern),
                Incident.location_description.ilike(pattern),
            )
        )
    if conditions:
        stmt = stmt.where(and_(*conditions))
    return stmt


async def list_incidents(
    db: AsyncSession,
    user: User,
    page: int = 1,
    page_size: int = 20,
    status: str | None = None,
    priority: str | None = None,
    category: str | None = None,
    verification_status: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    search: str | None = None,
    sort_by: str = "reported_at",
    sort_order: str = "desc",
) -> tuple[list[Incident], int]:
    """List incidents scoped strictly by the authenticated user's role."""
    stmt = select(Incident)
    count_stmt = select(func.count(Incident.id))

    if user.role == UserRole.CITIZEN.value:
        stmt = stmt.where(Incident.reporter_id == user.id)
        count_stmt = count_stmt.where(Incident.reporter_id == user.id)
    elif user.role == UserRole.RESCUE_TEAM.value:
        team_id = await _get_rescue_team_id_for_user(db, user.id)
        if team_id is None:
            return [], 0
        stmt = stmt.where(Incident.assigned_team_id == team_id)
        count_stmt = count_stmt.where(Incident.assigned_team_id == team_id)

    stmt = _apply_incident_filters(
        stmt, status, priority, category, verification_status, date_from, date_to, search
    )
    count_stmt = _apply_incident_filters(
        count_stmt, status, priority, category, verification_status, date_from, date_to, search
    )

    sort_map = {
        "reported_at": Incident.reported_at,
        "created_at": Incident.created_at,
        "priority_score": Incident.priority_score,
        "status": Incident.status,
    }
    sort_col = sort_map.get(sort_by, Incident.reported_at)
    order_expr = sort_col.asc() if sort_order.lower() == "asc" else sort_col.desc()

    total = int((await db.execute(count_stmt)).scalar_one() or 0)
    rows = (
        await db.execute(
            stmt.order_by(order_expr).offset((page - 1) * page_size).limit(page_size)
        )
    ).scalars().all()
    return list(rows), total


async def get_incident_by_id(
    db: AsyncSession,
    incident_id: UUID,
    user: User,
) -> Incident:
    incident = (await db.execute(select(Incident).where(Incident.id == incident_id))).scalar_one_or_none()
    if incident is None:
        raise NotFoundException("Incident not found")

    if user.role == UserRole.CITIZEN.value and incident.reporter_id != user.id:
        raise ForbiddenException("You can only view your own incident reports")
    if user.role == UserRole.RESCUE_TEAM.value:
        team_id = await _get_rescue_team_id_for_user(db, user.id)
        if team_id is None or incident.assigned_team_id != team_id:
            raise ForbiddenException("Rescue teams can only view incidents assigned to them")
    return incident


async def update_incident(
    db: AsyncSession,
    incident_id: UUID,
    payload: IncidentUpdateRequest,
    user: User,
) -> Incident:
    incident = await get_incident_by_id(db, incident_id, user)
    data = payload.model_dump(exclude_unset=True)

    if user.role == UserRole.CITIZEN.value:
        if incident.status in {
            IncidentStatus.RESOLVED.value,
            IncidentStatus.REJECTED.value,
            IncidentStatus.CANCELLED.value,
        }:
            raise BadRequestException("Closed incidents cannot be modified")
        allowed_citizen_fields = {
            "title",
            "description",
            "people_affected",
            "people_trapped",
            "injuries_reported",
            "medical_assistance_required",
            "vulnerable_groups",
            "contact_name",
            "contact_phone",
            "location_description",
        }
        data = {k: v for k, v in data.items() if k in allowed_citizen_fields}
    elif user.role == UserRole.RESCUE_TEAM.value:
        raise ForbiddenException("Rescue teams should update progress via assignments or status endpoints")

    if "description" in data:
        incident.original_description = data.pop("description")
    if "category" in data and data["category"] is not None:
        incident.category = data.pop("category").value
    for field, value in data.items():
        setattr(incident, field, value)

    # Recompute explainable priority recommendation whenever structured fields change
    priority_res = calculate_priority_recommendation(
        description=incident.translated_description or incident.original_description,
        people_trapped=incident.people_trapped,
        people_affected=incident.people_affected,
        injuries_reported=incident.injuries_reported,
        medical_assistance_required=incident.medical_assistance_required,
        vulnerable_groups=incident.vulnerable_groups,
    )
    incident.recommended_priority = priority_res.recommended_priority.value
    incident.priority_score = priority_res.score
    incident.priority_explanation = priority_res.explanation

    await log_audit_event(
        db,
        action="INCIDENT_UPDATED",
        entity_type="incident",
        entity_id=incident.id,
        actor_id=user.id,
        details={"updated_fields": list(payload.model_dump(exclude_unset=True).keys())},
    )
    await db.commit()
    await db.refresh(incident)
    return incident


async def verify_incident(
    db: AsyncSession,
    incident_id: UUID,
    payload: IncidentVerifyRequest,
    admin: User,
) -> Incident:
    """Authorized administrator verifies an incident and optionally overrides AI priority."""
    incident = await get_incident_by_id(db, incident_id, admin)
    validate_status_transition(incident.status, IncidentStatus.VERIFIED)

    prev_status = incident.status
    incident.verification_status = VerificationStatus.VERIFIED.value
    incident.verified_by_id = admin.id
    incident.verified_at = utc_now()
    incident.status = IncidentStatus.VERIFIED.value

    if payload.verified_priority is not None:
        incident.verified_priority = payload.verified_priority.value
        if payload.verified_priority.value != incident.recommended_priority:
            incident.priority_override_reason = payload.override_reason or "Coordinator override during verification"
    elif incident.recommended_priority:
        incident.verified_priority = incident.recommended_priority

    _record_status_history(
        db,
        incident.id,
        prev_status,
        IncidentStatus.VERIFIED.value,
        admin.id,
        remarks=payload.remarks or f"Verified with priority {incident.verified_priority}.",
    )
    await log_audit_event(
        db,
        action="INCIDENT_VERIFIED",
        entity_type="incident",
        entity_id=incident.id,
        actor_id=admin.id,
        details={
            "recommended_priority": incident.recommended_priority,
            "verified_priority": incident.verified_priority,
            "override_reason": incident.priority_override_reason,
        },
    )
    await create_notification(
        db=db,
        user_id=incident.reporter_id,
        event_type="INCIDENT_VERIFIED",
        title="Incident Report Verified",
        message=f"Your report '{incident.title}' has been verified by a coordinator.",
        related_incident_id=incident.id,
        payload={"verified_priority": incident.verified_priority},
    )
    await db.commit()
    await db.refresh(incident)

    await ws_manager.broadcast_event(
        event="INCIDENT_VERIFIED",
        data={
            "incident_id": str(incident.id),
            "title": incident.title,
            "status": incident.status,
            "verified_priority": incident.verified_priority,
            "recommended_priority": incident.recommended_priority,
        },
        target_roles={UserRole.ADMIN},
        target_user_ids={incident.reporter_id},
    )
    return incident


async def reject_incident(
    db: AsyncSession,
    incident_id: UUID,
    reason: str,
    admin: User,
) -> Incident:
    incident = await get_incident_by_id(db, incident_id, admin)
    validate_status_transition(incident.status, IncidentStatus.REJECTED)

    prev_status = incident.status
    incident.verification_status = VerificationStatus.REJECTED.value
    incident.verified_by_id = admin.id
    incident.verified_at = utc_now()
    incident.rejection_reason = reason
    incident.status = IncidentStatus.REJECTED.value

    _record_status_history(
        db, incident.id, prev_status, IncidentStatus.REJECTED.value, admin.id, remarks=reason
    )
    await log_audit_event(
        db,
        action="INCIDENT_REJECTED",
        entity_type="incident",
        entity_id=incident.id,
        actor_id=admin.id,
        details={"reason": reason},
    )
    await create_notification(
        db=db,
        user_id=incident.reporter_id,
        event_type="INCIDENT_STATUS_UPDATED",
        title="Incident Report Rejected",
        message=f"Your report '{incident.title}' was rejected: {reason}",
        related_incident_id=incident.id,
    )
    await db.commit()
    await db.refresh(incident)
    return incident


async def override_incident_priority(
    db: AsyncSession,
    incident_id: UUID,
    payload: IncidentPriorityOverrideRequest,
    admin: User,
) -> Incident:
    incident = await get_incident_by_id(db, incident_id, admin)
    old_verified = incident.verified_priority
    incident.verified_priority = payload.verified_priority.value
    incident.priority_override_reason = payload.reason

    _record_status_history(
        db,
        incident.id,
        incident.status,
        incident.status,
        admin.id,
        remarks=(
            f"Priority overridden from {old_verified or incident.recommended_priority} "
            f"to {payload.verified_priority.value}: {payload.reason}"
        ),
    )
    await log_audit_event(
        db,
        action="PRIORITY_OVERRIDDEN",
        entity_type="incident",
        entity_id=incident.id,
        actor_id=admin.id,
        details={
            "recommended_priority": incident.recommended_priority,
            "previous_verified_priority": old_verified,
            "new_verified_priority": payload.verified_priority.value,
            "reason": payload.reason,
        },
    )
    await db.commit()
    await db.refresh(incident)

    await ws_manager.broadcast_event(
        event="PRIORITY_UPDATED",
        data={
            "incident_id": str(incident.id),
            "recommended_priority": incident.recommended_priority,
            "verified_priority": incident.verified_priority,
            "reason": payload.reason,
        },
        target_roles={UserRole.ADMIN},
        target_user_ids={incident.reporter_id},
    )
    return incident


async def transition_incident_status(
    db: AsyncSession,
    incident_id: UUID,
    new_status: IncidentStatus,
    actor: User,
    remarks: str | None = None,
) -> Incident:
    incident = await get_incident_by_id(db, incident_id, actor)

    # Role guard for status updates
    if actor.role == UserRole.CITIZEN.value:
        if new_status != IncidentStatus.CANCELLED:
            raise ForbiddenException("Citizens can only cancel their own open incidents")
    elif actor.role == UserRole.RESCUE_TEAM.value:
        if new_status not in {
            IncidentStatus.TEAM_ACKNOWLEDGED,
            IncidentStatus.IN_PROGRESS,
            IncidentStatus.RESOLVED,
        }:
            raise ForbiddenException("Rescue teams may only transition to TEAM_ACKNOWLEDGED, IN_PROGRESS, or RESOLVED")

    validate_status_transition(incident.status, new_status)
    prev_status = incident.status
    incident.status = new_status.value

    _record_status_history(db, incident.id, prev_status, new_status.value, actor.id, remarks=remarks)
    await log_audit_event(
        db,
        action="INCIDENT_STATUS_UPDATED",
        entity_type="incident",
        entity_id=incident.id,
        actor_id=actor.id,
        details={"previous_status": prev_status, "new_status": new_status.value, "remarks": remarks},
    )
    await create_notification(
        db=db,
        user_id=incident.reporter_id,
        event_type="INCIDENT_STATUS_UPDATED",
        title="Incident Status Updated",
        message=f"'{incident.title}' status changed from {prev_status} to {new_status.value}.",
        related_incident_id=incident.id,
        payload={"previous_status": prev_status, "new_status": new_status.value},
    )
    await db.commit()
    await db.refresh(incident)

    target_users = {incident.reporter_id}
    if incident.assigned_team_id:
        team_leader_id = (
            await db.execute(
                select(RescueTeam.leader_user_id).where(RescueTeam.id == incident.assigned_team_id)
            )
        ).scalar_one_or_none()
        if team_leader_id:
            target_users.add(team_leader_id)

    await ws_manager.broadcast_event(
        event="INCIDENT_STATUS_UPDATED",
        data={
            "incident_id": str(incident.id),
            "previous_status": prev_status,
            "new_status": new_status.value,
            "remarks": remarks,
        },
        target_roles={UserRole.ADMIN},
        target_user_ids=target_users,
    )
    return incident


async def get_incident_history(
    db: AsyncSession,
    incident_id: UUID,
    user: User,
) -> list[IncidentUpdate]:
    await get_incident_by_id(db, incident_id, user)
    res = await db.execute(
        select(IncidentUpdate)
        .where(IncidentUpdate.incident_id == incident_id)
        .order_by(IncidentUpdate.created_at.desc())
    )
    return list(res.scalars().all())


async def save_incident_image(
    db: AsyncSession,
    incident_id: UUID,
    file: UploadFile,
    user: User,
) -> dict[str, Any]:
    """Validate and persist an image attachment for an incident."""
    incident = await get_incident_by_id(db, incident_id, user)
    content_type = (file.content_type or "").lower()
    if content_type not in settings.allowed_upload_types_set:
        raise BadRequestException(
            f"Unsupported file type '{content_type}'. Allowed: {', '.join(sorted(settings.allowed_upload_types_set))}",
            code="INVALID_FILE_TYPE",
        )

    data = await file.read()
    if len(data) == 0:
        raise BadRequestException("Uploaded file is empty", code="EMPTY_FILE")
    if len(data) > settings.MAX_UPLOAD_SIZE_BYTES:
        raise BadRequestException(
            f"File exceeds maximum size of {settings.MAX_UPLOAD_SIZE_BYTES} bytes",
            code="FILE_TOO_LARGE",
        )

    # Lightweight magic-byte check matching claimed MIME type
    valid_magic = (
        (content_type == "image/jpeg" and data.startswith(b"\xff\xd8\xff"))
        or (content_type == "image/png" and data.startswith(b"\x89PNG\r\n\x1a\n"))
        or (content_type == "image/webp" and data[:4] == b"RIFF" and data[8:12] == b"WEBP")
    )
    if not valid_magic:
        raise BadRequestException("File content does not match declared image type", code="INVALID_IMAGE_CONTENT")

    upload_dir = settings.upload_path
    upload_dir.mkdir(parents=True, exist_ok=True)
    safe_name = sanitize_filename(file.filename or "image", content_type_to_ext(content_type))
    target_path = upload_dir / safe_name
    target_path.write_bytes(data)

    attachment = {
        "filename": safe_name,
        "content_type": content_type,
        "size_bytes": len(data),
        "url": f"{settings.API_V1_PREFIX}/incidents/{incident.id}/attachments/{safe_name}",
        "uploaded_at": utc_now().isoformat(),
    }
    existing = list(incident.image_attachments or [])
    existing.append(attachment)
    incident.image_attachments = existing

    await db.commit()
    await db.refresh(incident)
    return attachment


async def get_nearby_incidents(
    db: AsyncSession,
    latitude: float,
    longitude: float,
    radius_meters: float = 5000.0,
) -> list[tuple[Incident, float]]:
    """Return non-cancelled incidents within radius_meters ordered by distance."""
    result = await db.execute(
        select(Incident).where(Incident.status != IncidentStatus.CANCELLED.value)
    )
    matches: list[tuple[Incident, float]] = []
    for inc in result.scalars().all():
        dist = haversine_distance_meters(latitude, longitude, inc.latitude, inc.longitude)
        if dist <= radius_meters:
            matches.append((inc, round(dist, 2)))
    matches.sort(key=lambda pair: pair[1])
    return matches
