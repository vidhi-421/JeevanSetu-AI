"""Explainable, deterministic, rule-based flood priority recommendation engine.

IMPORTANT:
- This is a prototype decision-support scoring model for hackathon demonstration.
- It is NOT an officially validated emergency triage standard.
- Missing/unknown information is tracked explicitly and NEVER treated as proof of safety.
- Authorized human coordinators must review and may override any recommendation.
"""

import re
from dataclasses import dataclass
from typing import Any

from app.core.config import settings
from app.models.base_mixins import PriorityLevel

DANGER_KEYWORDS: list[tuple[re.Pattern[str], int, str]] = [
    (re.compile(r"\b(rising rapidly|rising fast|neck[- ]deep|chest[- ]deep|rooftop|roof)\b", re.I), 15, "Rapidly rising/deep water or rooftop refuge mentioned"),
    (re.compile(r"\b(current|swept away|drowning|submerged|underwater)\b", re.I), 20, "Immediate drowning or strong-current hazard mentioned"),
    (re.compile(r"\b(collapse|collapsed|wall fell|bridge washed|electrocution|live wire)\b", re.I), 15, "Structural collapse or electrical hazard mentioned"),
    (re.compile(r"\b(no drinking water|no food|stranded since|hours stranded|overnight)\b", re.I), 8, "Prolonged stranding or essential supply depletion mentioned"),
]

VULNERABLE_GROUP_WEIGHTS: dict[str, int] = {
    "elderly": 12,
    "infant": 15,
    "infants": 15,
    "child": 10,
    "children": 10,
    "pregnant": 15,
    "pregnant woman": 15,
    "pregnant women": 15,
    "disabled": 14,
    "person with disability": 14,
    "bedridden": 15,
    "patient": 12,
}


@dataclass
class PriorityResult:
    recommended_priority: PriorityLevel
    score: int
    explanation: dict[str, Any]


def calculate_priority_recommendation(
    description: str,
    people_trapped: int | None = None,
    people_affected: int | None = None,
    injuries_reported: bool | None = None,
    medical_assistance_required: bool | None = None,
    vulnerable_groups: list[str] | None = None,
) -> PriorityResult:
    """Compute an explainable numerical score (0–100) and recommended priority level."""
    score = 0
    factors: list[dict[str, Any]] = []
    unknown_factors: list[str] = []

    # 1. Trapped people
    if people_trapped is None:
        unknown_factors.append("people_trapped (unknown — NOT assumed zero)")
    elif people_trapped >= 5:
        pts = 35
        score += pts
        factors.append({"factor": "people_trapped", "value": people_trapped, "points": pts, "reason": f"{people_trapped} people reported trapped (>=5)"})
    elif people_trapped >= 1:
        pts = 25
        score += pts
        factors.append({"factor": "people_trapped", "value": people_trapped, "points": pts, "reason": f"{people_trapped} people reported trapped"})
    else:
        factors.append({"factor": "people_trapped", "value": 0, "points": 0, "reason": "No people reported trapped"})

    # 2. People affected
    if people_affected is None:
        unknown_factors.append("people_affected (unknown)")
    elif people_affected >= 20:
        pts = 15
        score += pts
        factors.append({"factor": "people_affected", "value": people_affected, "points": pts, "reason": f"Large group affected ({people_affected})"})
    elif people_affected >= 5:
        pts = 10
        score += pts
        factors.append({"factor": "people_affected", "value": people_affected, "points": pts, "reason": f"Multiple people affected ({people_affected})"})
    elif people_affected >= 1:
        pts = 5
        score += pts
        factors.append({"factor": "people_affected", "value": people_affected, "points": pts, "reason": f"{people_affected} person(s) affected"})

    # 3. Injuries reported
    if injuries_reported is None:
        unknown_factors.append("injuries_reported (unknown — NOT assumed safe)")
    elif injuries_reported is True:
        pts = 20
        score += pts
        factors.append({"factor": "injuries_reported", "value": True, "points": pts, "reason": "Injuries explicitly reported"})
    else:
        factors.append({"factor": "injuries_reported", "value": False, "points": 0, "reason": "No injuries reported"})

    # 4. Medical assistance required
    if medical_assistance_required is None:
        unknown_factors.append("medical_assistance_required (unknown — NOT assumed unnecessary)")
    elif medical_assistance_required is True:
        pts = 20
        score += pts
        factors.append({"factor": "medical_assistance_required", "value": True, "points": pts, "reason": "Medical assistance requested"})
    else:
        factors.append({"factor": "medical_assistance_required", "value": False, "points": 0, "reason": "No medical assistance reported as required"})

    # 5. Vulnerable groups
    if vulnerable_groups is None:
        unknown_factors.append("vulnerable_groups (unknown)")
    elif len(vulnerable_groups) > 0:
        matched_pts = 0
        matched_labels: list[str] = []
        for group in vulnerable_groups:
            key = group.strip().lower()
            pts = VULNERABLE_GROUP_WEIGHTS.get(key, 8)
            matched_pts = max(matched_pts, pts)
            matched_labels.append(group)
        if len(vulnerable_groups) > 1:
            matched_pts = min(22, matched_pts + 5)
        score += matched_pts
        factors.append({
            "factor": "vulnerable_groups",
            "value": matched_labels,
            "points": matched_pts,
            "reason": f"Vulnerable groups reported: {', '.join(matched_labels)}",
        })

    # 6. Immediate flood danger indicators in description
    danger_pts = 0
    for pattern, pts, reason in DANGER_KEYWORDS:
        if pattern.search(description or ""):
            danger_pts += pts
            factors.append({"factor": "danger_indicator", "value": pattern.pattern, "points": pts, "reason": reason})
    if danger_pts > 25:
        # Cap keyword contribution so text alone cannot skew scores unboundedly
        excess = danger_pts - 25
        factors.append({"factor": "danger_indicator_cap", "value": None, "points": -excess, "reason": "Keyword bonus capped at 25 points"})
        danger_pts = 25
    score += danger_pts

    # Clamp to 0..100
    score = max(0, min(100, score))

    if score >= settings.PRIORITY_THRESHOLD_CRITICAL:
        level = PriorityLevel.CRITICAL
    elif score >= settings.PRIORITY_THRESHOLD_HIGH:
        level = PriorityLevel.HIGH
    elif score >= settings.PRIORITY_THRESHOLD_MEDIUM:
        level = PriorityLevel.MEDIUM
    else:
        level = PriorityLevel.LOW

    explanation: dict[str, Any] = {
        "model_type": "configurable_rule_based_prototype",
        "disclaimer": (
            "Prototype decision-support priority recommendation. "
            "NOT an officially validated emergency triage standard. "
            "Missing fields are NOT treated as evidence of safety."
        ),
        "score": score,
        "recommended_priority": level.value,
        "thresholds": {
            "CRITICAL": settings.PRIORITY_THRESHOLD_CRITICAL,
            "HIGH": settings.PRIORITY_THRESHOLD_HIGH,
            "MEDIUM": settings.PRIORITY_THRESHOLD_MEDIUM,
        },
        "contributing_factors": factors,
        "unknown_information": unknown_factors,
    }
    return PriorityResult(recommended_priority=level, score=score, explanation=explanation)
