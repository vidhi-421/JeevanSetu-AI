"""Explainable, rule-based priority recommendation (decision support only)."""

from typing import Any

from app.core.config import settings
from app.models.base_mixins import IncidentCategory, PriorityLevel

CATEGORY_WEIGHTS = {
    IncidentCategory.PEOPLE_TRAPPED.value: 35,
    IncidentCategory.MEDICAL_EMERGENCY.value: 30,
    IncidentCategory.EVACUATION_NEEDED.value: 25,
    IncidentCategory.RESIDENTIAL_FLOODING.value: 15,
    IncidentCategory.INFRASTRUCTURE_DAMAGE.value: 12,
    IncidentCategory.SUPPLY_SHORTAGE.value: 10,
    IncidentCategory.WATERLOGGING.value: 5,
    IncidentCategory.OTHER.value: 5,
}


def score_incident(
    category: str,
    people_affected: int | None,
    people_trapped: int | None,
    injuries_reported: bool | None,
    medical_assistance_required: bool | None,
    vulnerable_groups: list[str] | None,
) -> tuple[int, str, dict[str, Any]]:
    """Return (score 0-100, level, factor explanation). Unknowns are flagged, never assumed safe."""
    factors: list[dict[str, Any]] = []

    def add(name: str, points: int, reason: str) -> None:
        factors.append({"factor": name, "points": points, "reason": reason})

    add("category", CATEGORY_WEIGHTS.get(category, 5), f"Reported category: {category}")
    if people_trapped:
        add("trapped", min(30, 10 + people_trapped * 3), f"{people_trapped} people reported trapped")
    if injuries_reported:
        add("injuries", 12, "Injuries reported")
    if medical_assistance_required:
        add("medical", 10, "Medical assistance requested")
    if vulnerable_groups:
        add("vulnerable", min(12, 4 * len(vulnerable_groups)), ", ".join(vulnerable_groups))
    if people_affected:
        add("scale", min(10, people_affected // 5 + 2), f"{people_affected} people affected")

    unknown = [
        name
        for name, value in (
            ("people_trapped", people_trapped),
            ("injuries_reported", injuries_reported),
            ("people_affected", people_affected),
        )
        if value is None
    ]
    score = min(100, sum(f["points"] for f in factors))
    if score >= settings.PRIORITY_THRESHOLD_CRITICAL:
        level = PriorityLevel.CRITICAL.value
    elif score >= settings.PRIORITY_THRESHOLD_HIGH:
        level = PriorityLevel.HIGH.value
    elif score >= settings.PRIORITY_THRESHOLD_MEDIUM:
        level = PriorityLevel.MEDIUM.value
    else:
        level = PriorityLevel.LOW.value
    return score, level, {
        "factors": factors,
        "unknown_fields": unknown,
        "method": "rule_based_v1",
        "note": "Decision-support recommendation. Requires human verification.",
    }
