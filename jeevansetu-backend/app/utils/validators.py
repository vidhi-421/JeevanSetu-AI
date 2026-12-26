"""Validation helpers for coordinates, uploads, filenames, and text sanitization."""

import re
from pathlib import Path
from uuid import uuid4

SAFE_FILENAME_RE = re.compile(r"[^a-zA-Z0-9._-]+")


def validate_coordinates(latitude: float, longitude: float) -> tuple[float, float]:
    """Ensure WGS84 coordinate bounds."""
    if not (-90.0 <= latitude <= 90.0):
        raise ValueError("Latitude must be between -90 and 90 degrees")
    if not (-180.0 <= longitude <= 180.0):
        raise ValueError("Longitude must be between -180 and 180 degrees")
    return latitude, longitude


def sanitize_filename(original_name: str, fallback_ext: str = ".bin") -> str:
    """Create a collision-resistant safe filename preserving a validated extension."""
    cleaned = Path(original_name or "upload").name
    ext = Path(cleaned).suffix.lower()
    if ext not in {".jpg", ".jpeg", ".png", ".webp"}:
        ext = fallback_ext
    stem = SAFE_FILENAME_RE.sub("_", Path(cleaned).stem).strip("_")[:40] or "image"
    return f"{uuid4().hex}_{stem}{ext}"


def content_type_to_ext(content_type: str) -> str:
    """Map allowed image MIME types to file extensions."""
    mapping = {
        "image/jpeg": ".jpg",
        "image/png": ".png",
        "image/webp": ".webp",
    }
    return mapping.get(content_type.lower(), ".bin")
