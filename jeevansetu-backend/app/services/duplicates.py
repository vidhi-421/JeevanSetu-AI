"""Lightweight duplicate candidate detection (distance + time + token overlap)."""

from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.models import Incident, PotentialDuplicate
from app.utils.geospatial import bounding_box_around_point, haversine_distance_meters
from app.utils.helpers import ensure_utc, tokenize_text


def _jaccard(a: str, b: str) -> float:
    ta, tb = set(tokenize_text(a)), set(tokenize_text(b))
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


async def find_duplicates(db: AsyncSession, incident: Incident) -> int:
    min_lat, min_lon, max_lat, max_lon = bounding_box_around_point(
        incident.latitude, incident.longitude, settings.DUPLICATE_RADIUS_METERS
    )
    window_start = ensure_utc(incident.reported_at) - timedelta(
        hours=settings.DUPLICATE_TIME_WINDOW_HOURS
    )
    candidates = (
        await db.scalars(
            select(Incident).where(
                Incident.id != incident.id,
                Incident.latitude.between(min_lat, max_lat),
                Incident.longitude.between(min_lon, max_lon),
                Incident.reported_at >= window_start,
            )
        )
    ).all()
    found = 0
    for other in candidates:
        distance = haversine_distance_meters(
            incident.latitude, incident.longitude, other.latitude, other.longitude
        )
        if distance > settings.DUPLICATE_RADIUS_METERS:
            continue
        minutes = abs(
            (ensure_utc(incident.reported_at) - ensure_utc(other.reported_at)).total_seconds()
        ) / 60
        text_sim = _jaccard(incident.original_description, other.original_description)
        proximity = 1 - distance / settings.DUPLICATE_RADIUS_METERS
        recency = 1 - minutes / (settings.DUPLICATE_TIME_WINDOW_HOURS * 60)
        combined = round(0.45 * text_sim + 0.35 * proximity + 0.2 * max(0.0, recency), 3)
        if combined < settings.DUPLICATE_COMBINED_SCORE_THRESHOLD:
            continue
        db.add(
            PotentialDuplicate(
                incident_id=incident.id,
                candidate_incident_id=other.id,
                distance_meters=round(distance, 1),
                time_diff_minutes=round(minutes, 1),
                text_similarity=round(text_sim, 3),
                combined_score=combined,
                similarity_method="jaccard_geo_time_v1",
                evidence={"proximity": round(proximity, 3), "recency": round(recency, 3)},
            )
        )
        found += 1
    return found
