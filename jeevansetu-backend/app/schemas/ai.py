"""AI extraction, summarization, translation, and safety assistant schemas."""

from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, Field, field_validator


class IncidentExtractionResult(BaseModel):
    """Strict structured output expected from Gemini AI extraction.

    Fields may be null when not stated in the report — never fabricate missing facts.
    """

    incident_type: str = "flood"
    people_affected: int | None = Field(default=None, ge=0, le=100000)
    people_trapped: int | None = Field(default=None, ge=0, le=100000)
    injuries_reported: bool | None = None
    medical_assistance_required: bool | None = None
    vulnerable_groups: list[str] = Field(default_factory=list)
    situation_summary: str = ""
    missing_information: list[str] = Field(default_factory=list)
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)

    @field_validator("vulnerable_groups", "missing_information", mode="before")
    @classmethod
    def ensure_list(cls, value: Any) -> list[str]:
        if value is None:
            return []
        if isinstance(value, list):
            return [str(v).strip() for v in value if str(v).strip()]
        return [str(value).strip()]


class AIExtractRequest(BaseModel):
    description: str = Field(..., min_length=5, max_length=4000)
    language: Literal["en", "hi", "ta"] = "en"


class AIExtractResponse(BaseModel):
    extraction: IncidentExtractionResult
    provider: str
    ai_generated: bool = True
    disclaimer: str = (
        "AI-generated recommendation from unverified citizen input. "
        "Requires authorized human review before emergency dispatch."
    )


class AISummarizeRequest(BaseModel):
    description: str = Field(..., min_length=5, max_length=4000)
    verified_facts: dict[str, Any] | None = None
    language: Literal["en", "hi", "ta"] = "en"


class AISummarizeResponse(BaseModel):
    summary: str
    reported_vs_verified_note: str
    provider: str
    ai_generated: bool = True


class AITranslateRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=4000)
    source_language: Literal["en", "hi", "ta", "auto"] = "auto"
    target_language: Literal["en", "hi", "ta"] = "en"


class AITranslateResponse(BaseModel):
    original_text: str
    translated_text: str
    source_language: str
    target_language: str
    provider: str
    ai_generated: bool = True


class SafetyAssistantRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)
    language: Literal["en", "hi", "ta"] = "en"


class SafetySourceItem(BaseModel):
    id: str
    topic: str
    title: str
    content: str


class SafetyAssistantResponse(BaseModel):
    answer: str
    grounded_in_kb: bool
    sources: list[SafetySourceItem]
    unavailable_information_notice: str | None = None
    emergency_contacts_reminder: str
    provider: str


class AIProcessIncidentResponse(BaseModel):
    incident_id: UUID
    ai_processing_status: str
    extraction: IncidentExtractionResult | None = None
    summary: str | None = None
    recommended_priority: str | None = None
    priority_score: int | None = None
    potential_duplicates_found: int = 0
    error_message: str | None = None
    provider: str
