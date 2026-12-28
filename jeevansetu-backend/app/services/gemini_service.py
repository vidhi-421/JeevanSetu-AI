"""Dedicated server-side Google Gemini API client.

The frontend MUST NEVER call Gemini directly. All prompts, timeouts,
API key handling, and response sanitization live in this module.
"""

import json
import logging
import re
from typing import Any

import httpx

from app.core.config import settings
from app.core.exceptions import AIServiceException

logger = logging.getLogger("jeevansetu.gemini")

JSON_FENCE_RE = re.compile(r"```(?:json)?\s*(.*?)\s*```", re.DOTALL | re.IGNORECASE)


def _strip_json_fences(raw_text: str) -> str:
    match = JSON_FENCE_RE.search(raw_text)
    if match:
        return match.group(1).strip()
    return raw_text.strip()


class GeminiService:
    """Async client wrapper for Google Gemini generateContent REST API."""

    def __init__(self) -> None:
        self._timeout = settings.GEMINI_TIMEOUT_SECONDS

    @property
    def is_configured(self) -> bool:
        return settings.is_gemini_configured

    async def generate_text(
        self,
        prompt: str,
        system_instruction: str | None = None,
        temperature: float = 0.2,
        response_mime_type: str | None = None,
        max_output_tokens: int = 1024,
    ) -> str:
        """Send a prompt to Google Gemini and return raw text output.

        Raises AIServiceException on missing credentials, timeout, HTTP errors,
        or unexpected response format.
        """
        if not self.is_configured:
            raise AIServiceException(
                message="Google Gemini API key is not configured on the server.",
                code="GEMINI_NOT_CONFIGURED",
            )

        url = (
            f"{settings.GEMINI_API_BASE_URL.rstrip('/')}/models/"
            f"{settings.GEMINI_MODEL}:generateContent"
        )
        generation_config: dict[str, Any] = {
            "temperature": temperature,
            "maxOutputTokens": max_output_tokens,
        }
        if response_mime_type:
            generation_config["responseMimeType"] = response_mime_type

        body: dict[str, Any] = {
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": generation_config,
        }
        if system_instruction:
            body["systemInstruction"] = {"parts": [{"text": system_instruction}]}

        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": settings.GEMINI_API_KEY,
        }

        try:
            async with httpx.AsyncClient(timeout=self._timeout) as client:
                response = await client.post(url, json=body, headers=headers)
        except httpx.TimeoutException as exc:
            logger.warning("Gemini API request timed out after %.1fs", self._timeout)
            raise AIServiceException(
                message="Gemini AI request timed out.",
                code="GEMINI_TIMEOUT",
            ) from exc
        except httpx.HTTPError as exc:
            logger.warning("Gemini API network error: %s", type(exc).__name__)
            raise AIServiceException(
                message="Unable to reach Gemini AI service.",
                code="GEMINI_NETWORK_ERROR",
            ) from exc

        if response.status_code >= 400:
            logger.warning("Gemini API returned HTTP %d", response.status_code)
            raise AIServiceException(
                message=f"Gemini AI service returned status {response.status_code}.",
                code="GEMINI_API_ERROR",
            )

        try:
            data = response.json()
            candidates = data.get("candidates") or []
            if not candidates:
                raise ValueError("No candidates returned by Gemini")
            parts = candidates[0].get("content", {}).get("parts") or []
            text_out = "".join(str(p.get("text", "")) for p in parts).strip()
            if not text_out:
                raise ValueError("Empty text content returned by Gemini")
            return text_out
        except (ValueError, KeyError, TypeError) as exc:
            logger.warning("Unexpected Gemini API response structure: %s", exc)
            raise AIServiceException(
                message="Gemini AI returned an unexpected response format.",
                code="GEMINI_INVALID_RESPONSE",
            ) from exc

    async def generate_json(
        self,
        prompt: str,
        system_instruction: str | None = None,
        temperature: float = 0.0,
    ) -> dict[str, Any]:
        """Request structured JSON output from Gemini and parse safely."""
        raw = await self.generate_text(
            prompt=prompt,
            system_instruction=system_instruction,
            temperature=temperature,
            response_mime_type="application/json",
        )
        cleaned = _strip_json_fences(raw)
        try:
            parsed = json.loads(cleaned)
        except json.JSONDecodeError as exc:
            raise AIServiceException(
                message="Gemini AI did not return valid JSON.",
                code="GEMINI_INVALID_JSON",
            ) from exc
        if not isinstance(parsed, dict):
            raise AIServiceException(
                message="Gemini AI JSON output must be an object.",
                code="GEMINI_INVALID_JSON",
            )
        return parsed


gemini_service = GeminiService()
