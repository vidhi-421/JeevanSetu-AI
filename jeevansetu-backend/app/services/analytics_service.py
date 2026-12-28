"""Coordinator analytics and KPI aggregation service."""

from collections import Counter

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.assignment import Assignment
from app.models.base_mixins import (
    AssignmentStatus,
    DuplicateReviewStatus,
    IncidentStatus,
    TeamAvailabilityStatus,
    VerificationStatus,
)
from app.models.incident import Incident
from app.models.potential_duplicate import PotentialDuplicate
from app.models.rescue_team import RescueTeam
from app.models.resource import Resource, ResourceAllocation
from app.schemas.analytics import (
    AnalyticsOverviewResponse,
    IncidentAnalyticsResponse,
    PriorityAnalyticsResponse,
    RescuePerformanceResponse,
    ResourceAnalyticsResponse,
)
from app.utils.helpers import ensure_utc


async def get_overview_analytics(db: AsyncSession) -> AnalyticsOverviewResponse:
    incidents = list((await db.execute(select(Incident))).scalars().all())
    teams = list((await db.execute(select(RescueTeam))).scalars().all())
    total_resources = int((await db.execute(select(func.count(Resource.id)))).scalar_one() or 0)
    pending_dups = int(
        (
            await db.execute(
                select(func.count(PotentialDuplicate.id)).where(
                    PotentialDuplicate.review_status == DuplicateReviewStatus.PENDING.value
                )
            )
        ).scalar_one()
        or 0
    )

    active_statuses = {
        IncidentStatus.ASSIGNED.value,
        IncidentStatus.TEAM_ACKNOWLEDGED.value,
        IncidentStatus.IN_PROGRESS.value,
    }
    return AnalyticsOverviewResponse(
        total_incidents=len(incidents),
        pending_verification=sum(1 for i in incidents if i.verification_status == VerificationStatus.PENDING.value),
        verified_incidents=sum(1 for i in incidents if i.verification_status == VerificationStatus.VERIFIED.value),
        active_responses=sum(1 for i in incidents if i.status in active_statuses),
        resolved_incidents=sum(1 for i in incidents if i.status == IncidentStatus.RESOLVED.value),
        rejected_or_duplicate=sum(
            1 for i in incidents if i.status in {IncidentStatus.REJECTED.value, IncidentStatus.DUPLICATE.value}
        ),
        total_people_affected_reported=sum(i.people_affected or 0 for i in incidents),
        total_people_trapped_reported=sum(i.people_trapped or 0 for i in incidents),
        pending_duplicate_reviews=pending_dups,
        total_rescue_teams=len(teams),
        available_rescue_teams=sum(
            1 for t in teams if t.availability_status == TeamAvailabilityStatus.AVAILABLE.value
        ),
        total_resources=total_resources,
    )


async def get_incident_analytics(db: AsyncSession) -> IncidentAnalyticsResponse:
    incidents = list((await db.execute(select(Incident))).scalars().all())
    return IncidentAnalyticsResponse(
        by_status=dict(Counter(i.status for i in incidents)),
        by_category=dict(Counter(i.category for i in incidents)),
        by_ai_status=dict(Counter(i.ai_processing_status for i in incidents)),
        by_verification_status=dict(Counter(i.verification_status for i in incidents)),
        simulated_count=sum(1 for i in incidents if i.is_simulated),
    )


async def get_priority_analytics(db: AsyncSession) -> PriorityAnalyticsResponse:
    incidents = list((await db.execute(select(Incident))).scalars().all())
    scores = [i.priority_score for i in incidents if i.priority_score is not None]
    avg_score = round(sum(scores) / len(scores), 2) if scores else None
    override_count = sum(
        1
        for i in incidents
        if i.verified_priority and i.recommended_priority and i.verified_priority != i.recommended_priority
    )
    return PriorityAnalyticsResponse(
        by_recommended_priority=dict(Counter(i.recommended_priority for i in incidents if i.recommended_priority)),
        by_verified_priority=dict(Counter(i.verified_priority for i in incidents if i.verified_priority)),
        override_count=override_count,
        average_priority_score=avg_score,
    )


async def get_rescue_performance_analytics(db: AsyncSession) -> RescuePerformanceResponse:
    assignments = list((await db.execute(select(Assignment))).scalars().all())
    teams = list((await db.execute(select(RescueTeam))).scalars().all())

    ack_diffs: list[float] = []
    comp_diffs: list[float] = []
    for a in assignments:
        assigned_at = ensure_utc(a.assigned_at)
        ack_at = ensure_utc(a.acknowledged_at)
        comp_at = ensure_utc(a.completed_at)
        if assigned_at and ack_at:
            ack_diffs.append((ack_at - assigned_at).total_seconds() / 60.0)
        if assigned_at and comp_at:
            comp_diffs.append((comp_at - assigned_at).total_seconds() / 60.0)

    active_statuses = {
        AssignmentStatus.ASSIGNED.value,
        AssignmentStatus.ACKNOWLEDGED.value,
        AssignmentStatus.EN_ROUTE.value,
        AssignmentStatus.IN_PROGRESS.value,
    }
    return RescuePerformanceResponse(
        total_assignments=len(assignments),
        completed_assignments=sum(1 for a in assignments if a.status == AssignmentStatus.COMPLETED.value),
        active_assignments=sum(1 for a in assignments if a.status in active_statuses),
        average_acknowledgement_minutes=round(sum(ack_diffs) / len(ack_diffs), 2) if ack_diffs else None,
        average_completion_minutes=round(sum(comp_diffs) / len(comp_diffs), 2) if comp_diffs else None,
        assignments_by_status=dict(Counter(a.status for a in assignments)),
        teams_by_availability=dict(Counter(t.availability_status for t in teams)),
    )


async def get_resource_analytics(db: AsyncSession) -> ResourceAnalyticsResponse:
    resources = list((await db.execute(select(Resource))).scalars().all())
    allocations = list((await db.execute(select(ResourceAllocation))).scalars().all())

    by_category: dict[str, dict[str, int]] = {}
    for r in resources:
        bucket = by_category.setdefault(r.category, {"items": 0, "available": 0, "reserved": 0})
        bucket["items"] += 1
        bucket["available"] += r.available_quantity
        bucket["reserved"] += r.reserved_quantity

    return ResourceAnalyticsResponse(
        total_resource_items=len(resources),
        total_available_quantity=sum(r.available_quantity for r in resources),
        total_reserved_quantity=sum(r.reserved_quantity for r in resources),
        by_category=by_category,
        allocations_by_status=dict(Counter(a.status for a in allocations)),
    )
