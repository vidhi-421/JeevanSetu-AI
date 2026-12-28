"""Google Gemini AI endpoints (extraction, summarization, translation, safety assistant)."""

from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.dependencies import get_current_user, require_admin
from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import limit_requests
from app.models.user import User
from app.schemas.ai import (
    AIExtractRequest,
    AIExtractResponse,
    AIProcessIncidentResponse,
    AISummarizeRequest,
    AISummarizeResponse,
    AITranslateRequest,
    AITranslateResponse,
    SafetyAssistantRequest,
    SafetyAssistantResponse,
)
from app.services import (
    extraction_service,
    incident_service,
    safety_assistant,
    translation_service,
)

router = APIRouter(prefix="/ai", tags=["AI Intelligence"])

ai_rate_limit = limit_requests("ai", lambda: settings.RATE_LIMIT_AI_PER_MINUTE)


@router.post(
    "/extract",
    response_model=AIExtractResponse,
    dependencies=[Depends(ai_rate_limit)],
    summary="Extract structured flood incident details from text using Google Gemini",
)
async def extract_incident(
    payload: AIExtractRequest,
    _user: User = Depends(get_current_user),
) -> AIExtractResponse:
    return await extraction_service.extract_incident_info(
        description=payload.description,
        language=payload.language,
    )


@router.post(
    "/summarize",
    response_model=AISummarizeResponse,
    dependencies=[Depends(ai_rate_limit)],
    summary="Generate concise factual incident summary distinguishing reported vs verified info",
)
async def summarize_incident(
    payload: AISummarizeRequest,
    _user: User = Depends(require_admin),
) -> AISummarizeResponse:
    return await extraction_service.summarize_incident(
        description=payload.description,
        verified_facts=payload.verified_facts,
        language=payload.language,
    )


@router.post(
    "/translate",
    response_model=AITranslateResponse,
    dependencies=[Depends(ai_rate_limit)],
    summary="Translate flood emergency text across English, Hindi, and Tamil",
)
async def translate(
    payload: AITranslateRequest,
    _user: User = Depends(get_current_user),
) -> AITranslateResponse:
    return await translation_service.translate_text(
        text=payload.text,
        source_language=payload.source_language,
        target_language=payload.target_language,
    )


@router.post(
    "/safety-assistant",
    response_model=SafetyAssistantResponse,
    dependencies=[Depends(ai_rate_limit)],
    summary="Retrieval-grounded flood safety assistant (never fabricates routes or shelters)",
)
async def safety_qa(
    payload: SafetyAssistantRequest,
) -> SafetyAssistantResponse:
    return await safety_assistant.answer_safety_question(
        question=payload.question,
        language=payload.language,
    )


@router.post(
    "/process-incident/{incident_id}",
    response_model=AIProcessIncidentResponse,
    dependencies=[Depends(ai_rate_limit)],
    summary="Process or re-process an incident with Gemini AI, priority engine, and duplicate detection",
)
async def process_incident(
    incident_id: UUID,
    admin: User = Depends(require_admin),
    db: AsyncSession = Depends(get_db),
) -> AIProcessIncidentResponse:
    return await incident_service.process_incident_with_ai(
        db=db,
        incident_id=incident_id,
        actor=admin,
    )
