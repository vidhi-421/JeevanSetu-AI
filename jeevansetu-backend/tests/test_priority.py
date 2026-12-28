"""Tests for the explainable, deterministic flood priority engine."""

from app.models.base_mixins import PriorityLevel
from app.services.priority_service import calculate_priority_recommendation


def test_critical_priority_with_trapped_medical_and_elderly() -> None:
    res = calculate_priority_recommendation(
        description="Water rising rapidly; family on rooftop.",
        people_trapped=5,
        people_affected=5,
        injuries_reported=None,
        medical_assistance_required=True,
        vulnerable_groups=["elderly"],
    )
    assert res.recommended_priority == PriorityLevel.CRITICAL
    assert res.score >= 75
    assert any("injuries_reported" in item for item in res.explanation["unknown_information"])
    assert len(res.explanation["contributing_factors"]) >= 4


def test_missing_information_is_never_assumed_safe() -> None:
    res = calculate_priority_recommendation(
        description="Flood water near street.",
        people_trapped=None,
        people_affected=None,
        injuries_reported=None,
        medical_assistance_required=None,
        vulnerable_groups=None,
    )
    assert len(res.explanation["unknown_information"]) == 5
    assert "NOT an officially validated emergency triage standard" in res.explanation["disclaimer"]
    assert res.recommended_priority == PriorityLevel.LOW


def test_medium_and_high_thresholds() -> None:
    med = calculate_priority_recommendation(
        description="Multiple people stranded inside ground floor.",
        people_trapped=1,
        people_affected=3,
        injuries_reported=False,
        medical_assistance_required=False,
        vulnerable_groups=[],
    )
    assert med.recommended_priority == PriorityLevel.MEDIUM

    high = calculate_priority_recommendation(
        description="Chest-deep water entering rooms.",
        people_trapped=2,
        people_affected=6,
        injuries_reported=False,
        medical_assistance_required=True,
        vulnerable_groups=[],
    )
    assert high.recommended_priority == PriorityLevel.HIGH
