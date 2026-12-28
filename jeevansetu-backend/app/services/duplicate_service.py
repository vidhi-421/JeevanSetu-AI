"""Intelligent potential duplicate detection service.

Combines three configurable signals:
1. Geographic proximity (PostGIS ST_DWithin on PostgreSQL; indexed bbox + Haversine on SQLite).
2. Reporting time difference (within DUPLICATE_TIME_WINDOW_HOURS).
3. Text similarity (optional Sentence Transformers if installed & enabled; otherwise
   TF-IDF cosine + token Jaccard hybrid).

CRITICAL: NEVER automatically merges incidents. Candidate pairs are stored as PENDING
for authorized human administrator review.
"""

import logging
import math
from collections import Counter
from datetime import timedelta
from typing import Any
from uuid import UUID

from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.exceptions import BadRequestException, NotFoundException
from app.models.base_mixins import DuplicateReviewStatus, IncidentStatus
from app.models.incident import Incident
from app.models.potential_duplicate import PotentialDuplicate
from app.models.user import User
from app.services.notification_service import log_audit_event, notify_admins
from app.utils.geospatial import bounding_box_around_point, haversine_distance_meters
from app.utils.helpers import ensure_utc, tokenize_text, utc_now

logger = logging.getLogger("jeevansetu.duplicates")

_st_model: Any = None
_st_load_attempted = False


def _try_load_sentence_transformer() -> Any:
    """Lazily load SentenceTransformer if enabled and installed."""
    global _st_model, _st_load_attempted
    if not settings.ENABLE_SENTENCE_TRANSFORMERS:
        return None
    if _st_load_attempted:
        return _st_model
    _st_load_attempted = True
    try:
        from sentence_transformers import SentenceTransformer  # type: ignore[import-not-found]

        _st_model = SentenceTransformer(settings.SENTENCE_TRANSFORMER_MODEL)
        logger.info("Loaded SentenceTransformer model: %s", settings.SENTENCE_TRANSFORMER_MODEL)
    except Exception as exc:
        logger.info("SentenceTransformers unavailable (%s); using TF-IDF hybrid fallback.", exc)
        _st_model = None
    return _st_model


def compute_text_similarity(text_a: str, text_b: str) -> tuple[float, str]:
    """Compute text similarity in [0, 1] using SentenceTransformers or TF-IDF + Jaccard."""
    a = (text_a or "").strip()
    b = (text_b or "").strip()
    if not a or not b:
        return 0.0, "empty"

    model = _try_load_sentence_transformer()
    if model is not None:
        try:
            embeddings = model.encode([a, b], normalize_embeddings=True)
            cos = float(sum(float(x) * float(y) for x, y in zip(embeddings[0], embeddings[1])))
            return max(0.0, min(1.0, cos)), "sentence_transformers"
        except Exception:
            pass

    tokens_a = tokenize_text(a)
    tokens_b = tokenize_text(b)
    if not tokens_a or not tokens_b:
        return 0.0, "tfidf_jaccard_hybrid"

    set_a, set_b = set(tokens_a), set(tokens_b)
    jaccard = len(set_a & set_b) / len(set_a | set_b)

    # Lightweight pairwise TF-IDF cosine across the two documents
    vocab = set_a | set_b
    tf_a = Counter(tokens_a)
    tf_b = Counter(tokens_b)
    dot = 0.0
    norm_a = 0.0
    norm_b = 0.0
    for term in vocab:
        df = (1 if term in set_a else 0) + (1 if term in set_b else 0)
        idf = math.log((2 + 1) / (df + 1)) + 1.0
        wa = (tf_a.get(term, 0) / len(tokens_a)) * idf
        wb = (tf_b.get(term, 0) / len(tokens_b)) * idf
        dot += wa * wb
        norm_a += wa * wa
        norm_b += wb * wb
    cosine = dot / (math.sqrt(norm_a) * math.sqrt(norm_b)) if norm_a and norm_b else 0.0

    hybrid = 0.65 * cosine + 0.35 * jaccard
    return max(0.0, min(1.0, round(hybrid, 4))), "tfidf_jaccard_hybrid"


async def _fetch_nearby_candidates(
    db: AsyncSession,
    target: Incident,
    radius_meters: float,
    time_window_hours: float,
) -> list[tuple[Incident, float]]:
    """Fetch candidate incidents within spatial radius and time window."""
    reported_at = ensure_utc(target.reported_at) or utc_now()
    window_start = reported_at - timedelta(hours=time_window_hours)
    window_end = reported_at + timedelta(hours=time_window_hours)

    dialect_name = db.bind.dialect.name if db.bind is not None else "sqlite"

    if dialect_name == "postgresql":
        dist_expr = text(
            "ST_Distance(incidents.geom, ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography)"
        )
        stmt = (
            select(Incident, dist_expr.label("distance_m"))
            .where(
                Incident.id != target.id,
                Incident.status != IncidentStatus.CANCELLED.value,
                Incident.reported_at >= window_start,
                Incident.reported_at <= window_end,
                text(
                    "ST_DWithin(incidents.geom, "
                    "ST_SetSRID(ST_MakePoint(:lon, :lat), 4326)::geography, :radius)"
                ),
            )
            .params(lon=target.longitude, lat=target.latitude, radius=radius_meters)
        )
        rows = (await db.execute(stmt)).all()
        return [(row[0], float(row[1])) for row in rows]

    # SQLite fallback: indexed bounding-box pre-filter + exact Haversine distance
    min_lat, min_lon, max_lat, max_lon = bounding_box_around_point(
        target.latitude, target.longitude, radius_meters
    )
    stmt = select(Incident).where(
        Incident.id != target.id,
        Incident.status != IncidentStatus.CANCELLED.value,
        Incident.latitude.between(min_lat, max_lat),
        Incident.longitude.between(min_lon, max_lon),
        Incident.reported_at >= window_start,
        Incident.reported_at <= window_end,
    )
    incidents = (await db.execute(stmt)).scalars().all()
    results: list[tuple[Incident, float]] = []
    for cand in incidents:
        dist = haversine_distance_meters(
            target.latitude, target.longitude, cand.latitude, cand.longitude
        )
        if dist <= radius_meters:
            results.append((cand, dist))
    return results


async def detect_potential_duplicates(
    db: AsyncSession,
    incident_id: UUID,
    radius_meters: float | None = None,
    time_window_hours: float | None = None,
) -> list[PotentialDuplicate]:
    """Identify and persist potential duplicate candidates without merging them."""
    target = (await db.execute(select(Incident).where(Incident.id == incident_id))).scalar_one_or_none()
    if target is None:
        raise NotFoundException("Incident not found")

    radius = radius_meters if radius_meters is not None else settings.DUPLICATE_RADIUS_METERS
    window_hrs = (
        time_window_hours if time_window_hours is not None else settings.DUPLICATE_TIME_WINDOW_HOURS
    )
    target_time = ensure_utc(target.reported_at) or utc_now()
    target_text = f"{target.title} {target.translated_description or target.original_description}"

    candidates = await _fetch_nearby_candidates(db, target, radius, window_hrs)
    found: list[PotentialDuplicate] = []

    for cand, distance_m in candidates:
        cand_time = ensure_utc(cand.reported_at) or utc_now()
        time_diff_min = abs((target_time - cand_time).total_seconds()) / 60.0
        cand_text = f"{cand.title} {cand.translated_description or cand.original_description}"

        text_sim, method = compute_text_similarity(target_text, cand_text)
        geo_score = max(0.0, 1.0 - (distance_m / max(1.0, radius)))
        time_score = max(0.0, 1.0 - (time_diff_min / max(1.0, window_hrs * 60.0)))

        combined_score = round(0.40 * geo_score + 0.20 * time_score + 0.40 * text_sim, 4)

        qualifies = (
            combined_score >= settings.DUPLICATE_COMBINED_SCORE_THRESHOLD
            or (distance_m <= 250.0 and text_sim >= settings.DUPLICATE_TEXT_SIMILARITY_THRESHOLD)
        )
        if not qualifies:
            continue

        # Check existing pair in either direction to avoid duplicate candidate rows
        existing = (
            await db.execute(
                select(PotentialDuplicate).where(
                    (
                        (PotentialDuplicate.incident_id == target.id)
                        & (PotentialDuplicate.candidate_incident_id == cand.id)
                    )
                    | (
                        (PotentialDuplicate.incident_id == cand.id)
                        & (PotentialDuplicate.candidate_incident_id == target.id)
                    )
                )
            )
        ).scalar_one_or_none()
        if existing is not None:
            found.append(existing)
            continue

        pair = PotentialDuplicate(
            incident_id=target.id,
            candidate_incident_id=cand.id,
            distance_meters=round(distance_m, 2),
            time_diff_minutes=round(time_diff_min, 2),
            text_similarity=round(text_sim, 4),
            combined_score=combined_score,
            similarity_method=method,
            evidence={
                "geo_score": round(geo_score, 4),
                "time_score": round(time_score, 4),
                "text_similarity": round(text_sim, 4),
                "radius_meters_used": radius,
                "time_window_hours_used": window_hrs,
                "candidate_title": cand.title,
                "candidate_status": cand.status,
                "auto_merged": False,
                "note": "Requires authorized human review; never auto-merged.",
            },
            review_status=DuplicateReviewStatus.PENDING.value,
        )
        db.add(pair)
        await db.flush()
        found.append(pair)

    if found:
        await notify_admins(
            db=db,
            event_type="POTENTIAL_DUPLICATE_FOUND",
            title="Potential Duplicate Reports Detected",
            message=(
                f"{len(found)} possible duplicate candidate(s) found for incident '{target.title}'. "
                "Human review required before taking action."
            ),
            related_incident_id=target.id,
            payload={"incident_id": str(target.id), "candidate_count": len(found)},
        )

    await db.commit()
    for item in found:
        await db.refresh(item)
    return found


async def list_pending_duplicates(db: AsyncSession, limit: int = 100) -> list[PotentialDuplicate]:
    result = await db.execute(
        select(PotentialDuplicate)
        .where(PotentialDuplicate.review_status == DuplicateReviewStatus.PENDING.value)
        .order_by(PotentialDuplicate.combined_score.desc())
        .limit(limit)
    )
    return list(result.scalars().all())


async def list_incident_duplicates(db: AsyncSession, incident_id: UUID) -> list[PotentialDuplicate]:
    result = await db.execute(
        select(PotentialDuplicate)
        .where(
            (PotentialDuplicate.incident_id == incident_id)
            | (PotentialDuplicate.candidate_incident_id == incident_id)
        )
        .order_by(PotentialDuplicate.combined_score.desc())
    )
    return list(result.scalars().all())


async def review_duplicate_candidate(
    db: AsyncSession,
    duplicate_id: UUID,
    decision: DuplicateReviewStatus,
    reviewer: User,
    notes: str | None = None,
) -> PotentialDuplicate:
    """Authorized administrator confirms or dismisses a duplicate suggestion."""
    if decision not in {
        DuplicateReviewStatus.CONFIRMED_DUPLICATE,
        DuplicateReviewStatus.DISMISSED,
    }:
        raise BadRequestException(
            "Review decision must be CONFIRMED_DUPLICATE or DISMISSED"
        )

    dup = (
        await db.execute(select(PotentialDuplicate).where(PotentialDuplicate.id == duplicate_id))
    ).scalar_one_or_none()
    if dup is None:
        raise NotFoundException("Potential duplicate record not found")

    dup.review_status = decision.value
    dup.reviewed_by_id = reviewer.id
    dup.reviewed_at = utc_now()
    dup.review_notes = notes

    await log_audit_event(
        db=db,
        action="DUPLICATE_REVIEWED",
        entity_type="potential_duplicate",
        entity_id=dup.id,
        actor_id=reviewer.id,
        details={
            "decision": decision.value,
            "incident_id": str(dup.incident_id),
            "candidate_incident_id": str(dup.candidate_incident_id),
            "notes": notes,
        },
    )
    await db.commit()
    await db.refresh(dup)
    return dup
