"""General utility helpers for pagination, timestamps, and text normalization."""

import math
import re
from datetime import UTC, datetime
from typing import Any

TOKEN_RE = re.compile(r"\w+", re.UNICODE)


def utc_now() -> datetime:
    """Return timezone-aware current UTC datetime."""
    return datetime.now(UTC)


def ensure_utc(dt: datetime | None) -> datetime | None:
    """Normalize naive datetimes (e.g., from SQLite) to UTC-aware datetimes."""
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


def build_pagination_meta(page: int, page_size: int, total: int) -> dict[str, Any]:
    """Return predictable pagination metadata for frontend consumption."""
    total_pages = math.ceil(total / page_size) if page_size > 0 else 0
    return {
        "page": page,
        "page_size": page_size,
        "total": total,
        "total_pages": total_pages,
        "has_next": page < total_pages,
        "has_prev": page > 1,
    }


def tokenize_text(text: str) -> list[str]:
    """Simple Unicode-friendly lowercase tokenizer for fallback similarity."""
    return [tok.lower() for tok in TOKEN_RE.findall(text or "") if len(tok) > 1]
