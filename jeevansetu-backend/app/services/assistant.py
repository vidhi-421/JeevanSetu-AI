"""Provider-independent assistant interface with Gemini (when configured) and deterministic demo fallback."""

import logging
from dataclasses import dataclass, field
from typing import Any, Protocol

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)

SAFETY_KB: list[dict[str, str]] = [
    {"id": "kb-1", "topic": "trapped", "title": "If you are trapped by rising water",
     "content": "Move to the highest floor or roof. Do not enter flowing water. Signal with a bright cloth or torch. "
                "Call 112 (national emergency) and keep your phone charged."},
    {"id": "kb-2", "topic": "evacuation", "title": "Before evacuating",
     "content": "Switch off electricity and gas at the mains. Carry ID, medicines, drinking water and a charged phone. "
                "Follow routes announced by local authorities."},
    {"id": "kb-3", "topic": "water", "title": "Drinking water safety",
     "content": "Drink only boiled, chlorinated or sealed bottled water. Floodwater is contaminated."},
    {"id": "kb-4", "topic": "electric", "title": "Electrical hazards",
     "content": "Stay away from fallen power lines and submerged electrical equipment."},
    {"id": "kb-5", "topic": "contacts", "title": "Emergency numbers (India)",
     "content": "112 National Emergency · 1078 NDMA Disaster Helpline · 108 Ambulance · 101 Fire."},
]

EMERGENCY_REMINDER = (
    "JeevanSetu AI does not replace official emergency services. In immediate danger, call 112."
)

_KEYWORDS: dict[str, tuple[str, ...]] = {
    "report": ("report", "help", "madad", "मदद", "पानी भर", "flood", "trapped", "फंस", "rescue", "बचाव"),
    "shelter": ("shelter", "camp", "आश्रय", "shivir", "शिविर", "relief"),
    "status": ("status", "track", "स्थिति", "report id"),
    "trapped": ("trapped", "फंस", "roof", "छत"),
    "contacts": ("contact", "number", "call", "112", "नंबर"),
    "water": ("drinking", "पीने"),
}

_RESPONSES: dict[str, dict[str, str]] = {
    "report": {
        "en": "I can help you prepare an emergency report. Please share: your location, how many people are with you, "
              "whether anyone is injured or trapped, and anyone elderly, pregnant or with a disability. "
              "You will review the report before it is submitted.",
        "hi": "मैं आपातकालीन रिपोर्ट तैयार करने में मदद कर सकता हूँ। कृपया बताएं: आपका स्थान, आपके साथ कितने लोग हैं, "
              "क्या कोई घायल या फंसा हुआ है, और क्या कोई बुज़ुर्ग, गर्भवती या दिव्यांग व्यक्ति है। "
              "सबमिट करने से पहले आप रिपोर्ट की समीक्षा करेंगे।",
    },
    "shelter": {
        "en": "Open the Nearby Relief Shelters page to see shelters registered in JeevanSetu. "
              "Capacity shown there is only what administrators have recorded — confirm with local authorities.",
        "hi": "JeevanSetu में दर्ज राहत शिविर देखने के लिए 'नज़दीकी राहत शिविर' पेज खोलें। "
              "क्षमता केवल प्रशासकों द्वारा दर्ज जानकारी है — स्थानीय अधिकारियों से पुष्टि करें।",
    },
    "status": {
        "en": "Open 'My Reports' to see the backend-confirmed status and timeline of each report you submitted.",
        "hi": "आपकी हर रिपोर्ट की पुष्टि की गई स्थिति देखने के लिए 'मेरी रिपोर्ट' खोलें।",
    },
    "fallback": {
        "en": "I can help with reporting a flood emergency, finding relief shelters, tracking your report and safety "
              "guidance. What do you need?",
        "hi": "मैं बाढ़ आपातकाल की रिपोर्ट, राहत शिविर ढूँढने, रिपोर्ट ट्रैक करने और सुरक्षा जानकारी में मदद कर सकता हूँ। "
              "आपको क्या चाहिए?",
    },
}


@dataclass
class AssistantReply:
    text: str
    intent: str
    sources: list[dict[str, str]] = field(default_factory=list)
    suggested_action: str | None = None
    provider: str = "demo-deterministic"
    is_demo: bool = True


class AssistantProvider(Protocol):
    name: str

    async def reply(self, message: str, language: str, history: list[dict[str, Any]]) -> AssistantReply: ...


class DemoAssistantProvider:
    name = "demo-deterministic"

    async def reply(self, message: str, language: str, history: list[dict[str, Any]]) -> AssistantReply:
        lower = message.lower()
        lang = "hi" if language == "hi" or any("\u0900" <= ch <= "\u097f" for ch in message) else "en"
        intent = next((k for k, words in _KEYWORDS.items() if any(w in lower for w in words)), "fallback")
        sources = [kb for kb in SAFETY_KB if kb["topic"] == intent]
        if intent in ("trapped", "contacts", "water"):
            text = sources[0]["content"]
            if intent == "trapped":
                text = _RESPONSES["report"][lang] + "\n\n" + text
        else:
            text = _RESPONSES.get(intent, _RESPONSES["fallback"])[lang]
        action = {"report": "prepare_report", "trapped": "prepare_report",
                  "shelter": "open_shelters", "status": "open_reports"}.get(intent)
        return AssistantReply(text=text, intent=intent, sources=sources, suggested_action=action)


class GeminiAssistantProvider:
    """Server-side Google Gemini REST provider grounded in SAFETY_KB with safe demo fallback."""

    def __init__(self) -> None:
        self.name = settings.GEMINI_MODEL

    async def reply(self, message: str, language: str, history: list[dict[str, Any]]) -> AssistantReply:
        fallback = await DemoAssistantProvider().reply(message, language, history)
        kb_text = "\n".join(f"- {item['title']}: {item['content']}" for item in SAFETY_KB)
        system_prompt = (
            "You are JeevanSetu AI, a calm, concise, human-supervised flood-safety assistant for India.\n"
            f"Reply in the user's language (language code: {language}, or match the script of their message).\n"
            "Rules:\n"
            "- Never claim to replace official emergency services; mention 112 for immediate danger.\n"
            "- Never fabricate live evacuation routes, shelter availability, rescue ETAs, or dispatch confirmations.\n"
            "- Do not diagnose medical emergencies or promise a team is on the way.\n"
            "- Stay concise (2-5 short sentences) and actionable.\n"
            "- Use this curated safety knowledge base when relevant:\n"
            f"{kb_text}"
        )
        contents: list[dict[str, Any]] = []
        for turn in history[-8:]:
            role = "model" if turn.get("role") == "assistant" else "user"
            content = str(turn.get("content") or "").strip()
            if content:
                contents.append({"role": role, "parts": [{"text": content}]})
        contents.append({"role": "user", "parts": [{"text": message}]})

        url = f"{settings.GEMINI_API_BASE_URL.rstrip('/')}/models/{settings.GEMINI_MODEL}:generateContent"
        payload = {
            "systemInstruction": {"parts": [{"text": system_prompt}]},
            "contents": contents,
            "generationConfig": {"temperature": 0.3, "maxOutputTokens": 350},
        }
        try:
            async with httpx.AsyncClient(timeout=settings.GEMINI_TIMEOUT_SECONDS) as client:
                resp = await client.post(
                    url,
                    headers={"Content-Type": "application/json", "x-goog-api-key": settings.GEMINI_API_KEY.strip()},
                    json=payload,
                )
                resp.raise_for_status()
                data = resp.json()
            candidates = data.get("candidates") or []
            parts = ((candidates[0].get("content") or {}).get("parts") or []) if candidates else []
            text = " ".join(p.get("text", "") for p in parts if not p.get("thought")).strip()
            if not text:
                logger.warning("Gemini returned an empty response; falling back to demo provider.")
                return fallback
            return AssistantReply(
                text=text,
                intent=fallback.intent,
                sources=fallback.sources,
                suggested_action=fallback.suggested_action,
                provider=settings.GEMINI_MODEL,
                is_demo=False,
            )
        except httpx.TimeoutException:
            logger.warning(
                "Gemini request timed out after %.1fs; falling back to demo provider.",
                settings.GEMINI_TIMEOUT_SECONDS,
            )
            return fallback
        except httpx.HTTPStatusError as exc:
            status_code = exc.response.status_code
            if status_code == 429:
                logger.warning("Gemini rate limit exceeded (HTTP 429); falling back to demo provider.")
            else:
                logger.warning("Gemini returned HTTP %s; falling back to demo provider.", status_code)
            return fallback
        except Exception as exc:
            secret = settings.GEMINI_API_KEY.strip()
            safe_err = str(exc).replace(secret, "<REDACTED>") if secret else str(exc)
            logger.warning("Gemini call failed (%s: %s); falling back to demo provider.", type(exc).__name__, safe_err[:200])
            return fallback


def get_provider() -> AssistantProvider:
    if settings.is_gemini_configured:
        return GeminiAssistantProvider()
    return DemoAssistantProvider()
