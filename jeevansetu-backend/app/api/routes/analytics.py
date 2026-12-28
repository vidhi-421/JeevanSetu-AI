"""Operational analytics and audit log access (admin only)."""

from typing import Any

from fastapi import APIRouter, Depends
from sqlalchemy import func, select

from app.api.deps import DB, require_roles
from app.core.permissions import UserRole
from app.models import AuditLog, Incident, PotentialDuplicate, RescueTeam, Resource, User
from app.models.base_mixins import DuplicateReviewStatus, IncidentStatus, TeamAvailabilityStatus
from app.schemas.analytics import AnalyticsOverviewResponse

router = APIRouter(tags=["analytics"])
admin_only = require_roles(UserRole.ADMIN)

ACTIVE = [IncidentStatus.ASSIGNED.value, IncidentStatus.TEAM_ACKNOWLEDGED.value, IncidentStatus.IN_PROGRESS.value]


@router.get("/analytics/overview", response_model=AnalyticsOverviewResponse)
async def overview(db: DB, _: User = Depends(admin_only)) -> AnalyticsOverviewResponse:
    async def count(model: Any, *where: Any) -> int:
        return int(await db.scalar(select(func.count()).select_from(model).where(*where)) or 0)

    return AnalyticsOverviewResponse(
        total_incidents=await count(Incident),
        pending_verification=await count(Incident, Incident.verification_status == "PENDING"),
        verified_incidents=await count(Incident, Incident.verification_status == "VERIFIED"),
        active_responses=await count(Incident, Incident.status.in_(ACTIVE)),
        resolved_incidents=await count(Incident, Incident.status == IncidentStatus.RESOLVED.value),
        rejected_or_duplicate=await count(
            Incident, Incident.status.in_([IncidentStatus.REJECTED.value, IncidentStatus.DUPLICATE.value])),
        total_people_affected_reported=int(await db.scalar(select(func.coalesce(func.sum(Incident.people_affected), 0))) or 0),
        total_people_trapped_reported=int(await db.scalar(select(func.coalesce(func.sum(Incident.people_trapped), 0))) or 0),
        pending_duplicate_reviews=await count(
            PotentialDuplicate, PotentialDuplicate.review_status == DuplicateReviewStatus.PENDING.value),
        total_rescue_teams=await count(RescueTeam),
        available_rescue_teams=await count(
            RescueTeam, RescueTeam.availability_status == TeamAvailabilityStatus.AVAILABLE.value),
        total_resources=await count(Resource),
    )


@router.get("/audit-logs")
async def audit_logs(db: DB, _: User = Depends(admin_only), limit: int = 100) -> list[dict[str, Any]]:
    rows = await db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(limit, 500)))
    return [
        {"id": str(r.id), "actor_id": str(r.actor_id) if r.actor_id else None, "action": r.action,
         "entity_type": r.entity_type, "entity_id": r.entity_id, "details": r.details,
         "created_at": r.created_at.isoformat()}
        for r in rows.all()
    ]
