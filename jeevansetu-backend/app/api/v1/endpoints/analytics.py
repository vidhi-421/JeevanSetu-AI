"""Coordinator analytics endpoints (Admin only)."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import require_admin
from app.core.database import get_db
from app.models.user import User
from app.schemas.analytics import (
    AnalyticsOverviewResponse,
    IncidentAnalyticsResponse,
    PriorityAnalyticsResponse,
    RescuePerformanceResponse,
    ResourceAnalyticsResponse,
)
from app.services import analytics_service

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/overview", response_model=AnalyticsOverviewResponse, summary="Platform overview KPIs")
async def overview(
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> AnalyticsOverviewResponse:
    return await analytics_service.get_overview_analytics(db)


@router.get("/incidents", response_model=IncidentAnalyticsResponse, summary="Incident breakdowns")
async def incidents(
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> IncidentAnalyticsResponse:
    return await analytics_service.get_incident_analytics(db)


@router.get("/priorities", response_model=PriorityAnalyticsResponse, summary="Priority and override stats")
async def priorities(
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> PriorityAnalyticsResponse:
    return await analytics_service.get_priority_analytics(db)


@router.get(
    "/rescue-performance",
    response_model=RescuePerformanceResponse,
    summary="Rescue team response & completion metrics",
)
async def rescue_performance(
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> RescuePerformanceResponse:
    return await analytics_service.get_rescue_performance_analytics(db)


@router.get("/resources", response_model=ResourceAnalyticsResponse, summary="Relief inventory stats")
async def resources(
    _admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> ResourceAnalyticsResponse:
    return await analytics_service.get_resource_analytics(db)
