"""AI Module D: Retrieval-grounded flood-safety assistant.

Strictly answers ONLY from the curated flood-safety knowledge base.
Never fabricates evacuation routes, live shelter availability, or unverified conditions.
"""

import re

from app.core.exceptions import AIServiceException
from app.schemas.ai import SafetyAssistantResponse, SafetySourceItem
from app.services.flood_safety_kb import FLOOD_SAFETY_KB, KBEntry
from app.services.gemini_service import gemini_service
from app.utils.helpers import tokenize_text

DYNAMIC_UNAVAILABLE_RE = re.compile(
    r"\b(route|evacuation route|which road|open road|shelter|shelters|relief camp|camp open|"
    r"bus|train|weather forecast|water level|dam release|live status|safe to travel|nearest shelter)\b",
    re.I,
)

EMERGENCY_REMINDER = (
    "In an immediate life-threatening emergency, contact official emergency services "
    "(e.g., 112 in India or your local disaster management authority)."
)

SAFETY_SYSTEM_PROMPT = """You are the JeevanSetu AI Flood-Safety Assistant.
STRICT RULES:
1. Answer ONLY using the provided VERIFIED KNOWLEDGE BASE excerpts.
2. NEVER invent, guess, or suggest specific evacuation routes, open roads, live water levels, or shelter availability.
3. If the user asks for information not covered in the excerpts (such as routes, shelters, or live flood status), explicitly state that this information is unavailable in the knowledge base and advise checking official emergency authorities.
4. Keep guidance calm, clear, concise, and focused exclusively on flood safety.
"""


def retrieve_kb_entries(question: str, top_k: int = 3) -> list[KBEntry]:
    """Retrieve matching curated flood-safety KB items using keyword & token overlap."""
    tokens = set(tokenize_text(question))
    scored: list[tuple[int, KBEntry]] = []
    for entry in FLOOD_SAFETY_KB:
        kw_set = {k.lower() for k in entry["keywords"]}
        title_tokens = set(tokenize_text(entry["title"]))
        overlap = len(tokens & kw_set) * 2 + len(tokens & title_tokens)
        if overlap > 0:
            scored.append((overlap, entry))
    scored.sort(key=lambda item: item[0], reverse=True)
    return [entry for _, entry in scored[:top_k]]


async def answer_safety_question(
    question: str,
    language: str = "en",
) -> SafetyAssistantResponse:
    """Answer a flood-safety question strictly grounded in FLOOD_SAFETY_KB."""
    matches = retrieve_kb_entries(question)
    asks_unavailable = bool(DYNAMIC_UNAVAILABLE_RE.search(question))

    unavailable_notice: str | None = None
    if asks_unavailable:
        unavailable_notice = (
            "Live evacuation routes, road closures, water-level forecasts, and verified shelter "
            "availability are NOT stored in this knowledge base and cannot be provided or guessed. "
            "Please rely on official district/state disaster alerts and emergency responders."
        )

    sources = [
        SafetySourceItem(
            id=entry["id"],
            topic=entry["topic"],
            title=entry["title"],
            content=entry["content"],
        )
        for entry in matches
    ]

    if not matches:
        return SafetyAssistantResponse(
            answer=(
                "I do not have verified guidance in the flood-safety knowledge base for that specific question. "
                + (unavailable_notice + " " if unavailable_notice else "")
                + "Please follow instructions from official emergency authorities."
            ).strip(),
            grounded_in_kb=False,
            sources=[],
            unavailable_information_notice=unavailable_notice
            or "No matching verified entry found in the curated flood-safety knowledge base.",
            emergency_contacts_reminder=EMERGENCY_REMINDER,
            provider="kb_retrieval_no_match",
        )

    context_text = "\n\n".join(
        f"[{entry['id']}] {entry['title']}: {entry['content']}" for entry in matches
    )

    if gemini_service.is_configured:
        prompt = f"""Answer the user's flood-safety question in language '{language}'.
Use ONLY these verified knowledge base excerpts:

{context_text}

User Question:
\"\"\"{question.strip()}\"\"\"
"""
        try:
            answer = await gemini_service.generate_text(
                prompt=prompt,
                system_instruction=SAFETY_SYSTEM_PROMPT,
                temperature=0.1,
                max_output_tokens=400,
            )
            if unavailable_notice and unavailable_notice[:40].lower() not in answer.lower():
                answer = f"{answer}\n\nNote: {unavailable_notice}"
            return SafetyAssistantResponse(
                answer=answer,
                grounded_in_kb=True,
                sources=sources,
                unavailable_information_notice=unavailable_notice,
                emergency_contacts_reminder=EMERGENCY_REMINDER,
                provider="google_gemini_kb_grounded",
            )
        except AIServiceException:
            # Safe deterministic fallback strictly returning curated KB text
            pass

    fallback_lines = [f"- **{entry['title']}**: {entry['content']}" for entry in matches]
    answer_text = "Verified general flood-safety guidance:\n" + "\n".join(fallback_lines)
    if unavailable_notice:
        answer_text += f"\n\nNote: {unavailable_notice}"

    return SafetyAssistantResponse(
        answer=answer_text,
        grounded_in_kb=True,
        sources=sources,
        unavailable_information_notice=unavailable_notice,
        emergency_contacts_reminder=EMERGENCY_REMINDER,
        provider="kb_retrieval_fallback",
    )
