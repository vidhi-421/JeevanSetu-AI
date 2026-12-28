"""Geospatial map endpoints returning Leaflet-compatible RFC 7946 GeoJSON.

PRIVACY: Incident map responses NEVER expose private citizen contact details
(contact_name, contact_phone, email, or reporter_id).
"""

from datetime import datetime
from typing import Any

from fastapi import APIRouter, Depends, Query
from sqlalchemy import and_, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import require_admin_or_rescue
from app.core.database import get_db
from app.core.exceptions import BadRequestException
from app.models.base_mixins import IncidentStatus
from app.models.incident import Incident
from app.models.rescue_team import RescueTeam
from app.models.user import User
from app.utils.geospatial import (
    build_geojson_feature,
    build_geojson_feature_collection,
    parse_bbox,
)

router = APIRouter(prefix="/maps", tags=["Maps & Geospatial"])


@router.get(
    "/incidents",
    summary="Get Leaflet-compatible GeoJSON FeatureCollection of flood incidents (privacy-safe)",
)
async def map_incidents(
    priority: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    date_from: datetime | None = Query(default=None),
    date_to: datetime | None = Query(default=None),
    bbox: str | None = Query(
        default=None,
        description="Bounding box: min_lon,min_lat,max_lon,max_lat",
    ),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(Incident).where(
        Incident.status.notin_([IncidentStatus.REJECTED.value, IncidentStatus.CANCELLED.value])
    )
    conditions = []
    if priority:
        conditions.append(
            or_(Incident.verified_priority == priority, Incident.recommended_priority == priority)
        )
    if status_filter:
        conditions.append(Incident.status == status_filter)
    if date_from:
        conditions.append(Incident.reported_at >= date_from)
    if date_to:
        conditions.append(Incident.reported_at <= date_to)
    if bbox:
        try:
            min_lon, min_lat, max_lon, max_lat = parse_bbox(bbox)
        except ValueError as exc:
            raise BadRequestException(str(exc), code="INVALID_BBOX") from exc
        conditions.append(
            and_(
                Incident.longitude.between(min_lon, max_lon),
                Incident.latitude.between(min_lat, max_lat),
            )
        )
    if conditions:
        stmt = stmt.where(and_(*conditions))

    incidents = (await db.execute(stmt.order_by(Incident.reported_at.desc()))).scalars().all()

    features = [
        build_geojson_feature(
            feature_id=str(inc.id),
            latitude=inc.latitude,
            longitude=inc.longitude,
            properties={
                "title": inc.title,
                "category": inc.category,
                "status": inc.status,
                "verification_status": inc.verification_status,
                "recommended_priority": inc.recommended_priority,
                "verified_priority": inc.verified_priority,
                "effective_priority": inc.verified_priority or inc.recommended_priority,
                "priority_score": inc.priority_score,
                "people_affected": inc.people_affected,
                "people_trapped": inc.people_trapped,
                "location_description": inc.location_description,
                "reported_at": inc.reported_at.isoformat(),
                "is_simulated": inc.is_simulated,
                # Intentionally excludes contact_name, contact_phone, and reporter_id
            },
        )
        for inc in incidents
    ]
    return build_geojson_feature_collection(features)


@router.get(
    "/teams",
    summary="Get Leaflet-compatible GeoJSON FeatureCollection of rescue teams (Admin/Rescue only)",
)
async def map_teams(
    availability_status: str | None = Query(default=None),
    bbox: str | None = Query(default=None, description="Bounding box: min_lon,min_lat,max_lon,max_lat"),
    _user: User = Depends(require_admin_or_rescue),
    db: AsyncSession = Depends(get_db),
) -> dict[str, Any]:
    stmt = select(RescueTeam).where(
        RescueTeam.current_latitude.is_not(None),
        RescueTeam.current_longitude.is_not(None),
    )
    if availability_status:
        stmt = stmt.where(RescueTeam.availability_status == availability_status)
    if bbox:
        try:
            min_lon, min_lat, max_lon, max_lat = parse_bbox(bbox)
        except ValueError as exc:
            raise BadRequestException(str(exc), code="INVALID_BBOX") from exc
        stmt = stmt.where(
            RescueTeam.current_longitude.between(min_lon, max_lon),
            RescueTeam.current_latitude.between(min_lat, max_lat),
        )

    teams = (await db.execute(stmt)).scalars().all()
    features = [
        build_geojson_feature(
            feature_id=str(team.id),
            latitude=team.current_latitude or 0.0,
            longitude=team.current_longitude or 0.0,
            properties={
                "name": team.name,
                "leader_name": team.leader_name,
                "team_size": team.team_size,
                "availability_status": team.availability_status,
                "base_location": team.base_location,
                "equipment": team.equipment or [],
            },
        )
        for team in teams
    ]
    return build_geojson_feature_collection(features)
