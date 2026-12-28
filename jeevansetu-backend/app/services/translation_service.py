"""AI Module C: Multilingual translation service (English, Hindi, Tamil)."""

from app.schemas.ai import AITranslateResponse
from app.services.gemini_service import gemini_service

LANGUAGE_NAMES: dict[str, str] = {
    "en": "English",
    "hi": "Hindi",
    "ta": "Tamil",
    "auto": "auto-detected source language",
}

TRANSLATION_SYSTEM_PROMPT = """You are a precise translator for flood emergency reports.
Translate faithfully without adding, removing, omitting, or altering numbers, medical needs,
names, or location details. Return ONLY the translated text."""


async def translate_text(
    text: str,
    source_language: str = "auto",
    target_language: str = "en",
) -> AITranslateResponse:
    """Translate between English, Hindi, and Tamil while preserving the original text."""
    original = text.strip()
    if source_language == target_language and source_language != "auto":
        return AITranslateResponse(
            original_text=original,
            translated_text=original,
            source_language=source_language,
            target_language=target_language,
            provider="passthrough_same_language",
            ai_generated=False,
        )

    src_label = LANGUAGE_NAMES.get(source_language, source_language)
    tgt_label = LANGUAGE_NAMES.get(target_language, target_language)
    prompt = f"""Translate the following flood emergency text from {src_label} into {tgt_label}.
Preserve all counts, names, landmarks, and urgency accurately.

Text:
\"\"\"{original}\"\"\"
"""
    translated = await gemini_service.generate_text(
        prompt=prompt,
        system_instruction=TRANSLATION_SYSTEM_PROMPT,
        temperature=0.1,
        max_output_tokens=1024,
    )
    return AITranslateResponse(
        original_text=original,
        translated_text=translated,
        source_language=source_language,
        target_language=target_language,
        provider="google_gemini",
        ai_generated=True,
    )
