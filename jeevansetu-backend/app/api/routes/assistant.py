"""Shared text/voice assistant conversations and provider capability status."""

from typing import Any
from uuid import UUID

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.api.deps import DB, OptionalUser
from app.core.config import settings
from app.core.exceptions import ForbiddenException, NotFoundException
from app.core.rate_limit import limit_requests
from app.models import Conversation, ConversationMessage
from app.services.assistant import EMERGENCY_REMINDER, SAFETY_KB, get_provider

router = APIRouter(prefix="/assistant", tags=["assistant"])
ai_limit = Depends(limit_requests("ai", lambda: settings.RATE_LIMIT_AI_PER_MINUTE))


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000)
    language: str = Field(default="en", max_length=16)
    channel: str = Field(default="text", pattern="^(text|voice)$")
    conversation_id: UUID | None = None


class ChatResponse(BaseModel):
    conversation_id: UUID
    reply: str
    intent: str
    suggested_action: str | None
    sources: list[dict[str, str]]
    provider: str
    is_demo: bool
    emergency_reminder: str


@router.get("/capabilities")
async def capabilities() -> dict[str, Any]:
    """Honest capability report reflecting configured server-side providers."""
    llm = (
        {"provider": settings.GEMINI_MODEL, "connected": True}
        if settings.is_gemini_configured
        else {"provider": "demo-deterministic", "connected": False}
    )
    return {
        "llm": llm,
        "speech_to_text": {"provider": "browser-web-speech", "connected": False, "note": "Client-side where supported"},
        "text_to_speech": {"provider": "browser-speech-synthesis", "connected": False},
        "translation": {"provider": None, "connected": False},
        "image_analysis": {"provider": None, "connected": False},
        "telephony": {"provider": None, "connected": False},
    }


@router.get("/safety")
async def safety_kb() -> list[dict[str, str]]:
    return SAFETY_KB


@router.post("/chat", response_model=ChatResponse, dependencies=[ai_limit])
async def chat(payload: ChatRequest, db: DB, user: OptionalUser) -> ChatResponse:
    conversation: Conversation | None = None
    if payload.conversation_id:
        conversation = await db.scalar(
            select(Conversation).options(selectinload(Conversation.messages))
            .where(Conversation.id == payload.conversation_id)
        )
        if conversation and conversation.user_id and (user is None or conversation.user_id != user.id):
            raise ForbiddenException()
    if conversation is None:
        conversation = Conversation(user_id=user.id if user else None, language=payload.language,
                                    channel=payload.channel)
        conversation.messages = []
        db.add(conversation)
        await db.flush()
    history = [{"role": m.role, "content": m.content} for m in conversation.messages]
    reply = await get_provider().reply(payload.message, payload.language, history)
    conversation.language = payload.language
    db.add(ConversationMessage(conversation_id=conversation.id, role="user", channel=payload.channel,
                               content=payload.message))
    db.add(ConversationMessage(conversation_id=conversation.id, role="assistant", channel=payload.channel,
                               content=reply.text, meta={"intent": reply.intent, "provider": reply.provider}))
    await db.commit()
    return ChatResponse(conversation_id=conversation.id, reply=reply.text, intent=reply.intent,
                        suggested_action=reply.suggested_action, sources=reply.sources,
                        provider=reply.provider, is_demo=reply.is_demo,
                        emergency_reminder=EMERGENCY_REMINDER)


@router.get("/conversations/{conversation_id}")
async def get_conversation(conversation_id: UUID, db: DB, user: OptionalUser) -> dict[str, Any]:
    conversation = await db.scalar(
        select(Conversation).options(selectinload(Conversation.messages))
        .where(Conversation.id == conversation_id)
    )
    if conversation is None:
        raise NotFoundException("Conversation not found")
    if conversation.user_id and (user is None or conversation.user_id != user.id):
        raise ForbiddenException()
    return {
        "id": str(conversation.id),
        "language": conversation.language,
        "messages": [
            {"role": m.role, "channel": m.channel, "content": m.content, "created_at": m.created_at.isoformat()}
            for m in conversation.messages
        ],
    }
