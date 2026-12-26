"""Application configuration loaded from environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Typed environment-driven application settings."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Application
    ENVIRONMENT: Literal["development", "staging", "production", "test"] = "development"
    APP_NAME: str = "JeevanSetu AI Backend"
    APP_VERSION: str = "1.0.0"
    API_V1_PREFIX: str = "/api/v1"
    DEBUG: bool = False

    # Database
    DATABASE_URL: str = "sqlite+aiosqlite:///./jeevansetu_dev.db"

    # Google Gemini AI (server-side only)
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.0-flash"
    GEMINI_API_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta"
    GEMINI_TIMEOUT_SECONDS: float = 20.0
    GEMINI_ENABLED: bool = True

    # JWT & Auth
    JWT_SECRET_KEY: str = "dev-only-insecure-secret-change-me-in-production-32bytes"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # CORS
    FRONTEND_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    # Uploads
    UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_SIZE_BYTES: int = 5 * 1024 * 1024  # 5 MB
    ALLOWED_UPLOAD_TYPES: str = "image/jpeg,image/png,image/webp"

    # Rate limits (requests per minute per IP/client)
    RATE_LIMIT_AUTH_PER_MINUTE: int = 15
    RATE_LIMIT_AI_PER_MINUTE: int = 20
    RATE_LIMIT_REPORT_PER_MINUTE: int = 30
    RATE_LIMIT_ENABLED: bool = True

    # Duplicate detection thresholds
    DUPLICATE_RADIUS_METERS: float = 1000.0
    DUPLICATE_TIME_WINDOW_HOURS: float = 24.0
    DUPLICATE_TEXT_SIMILARITY_THRESHOLD: float = 0.35
    DUPLICATE_COMBINED_SCORE_THRESHOLD: float = 0.50
    ENABLE_SENTENCE_TRANSFORMERS: bool = False
    SENTENCE_TRANSFORMER_MODEL: str = "all-MiniLM-L6-v2"

    # Priority engine thresholds (prototype decision-support model)
    PRIORITY_THRESHOLD_CRITICAL: int = Field(default=75, ge=1, le=100)
    PRIORITY_THRESHOLD_HIGH: int = Field(default=50, ge=1, le=100)
    PRIORITY_THRESHOLD_MEDIUM: int = Field(default=25, ge=1, le=100)

    # Seed defaults
    SEED_DEMO_ADMIN_EMAIL: str = "admin@jeevansetu.example.com"
    SEED_DEMO_ADMIN_PASSWORD: str = "Admin@12345ChangeMe!"

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def normalize_database_url(cls, value: str) -> str:
        """Convert legacy postgres:// URLs from PaaS providers to asyncpg dialect."""
        if not isinstance(value, str):
            return value
        if value.startswith("postgres://"):
            return value.replace("postgres://", "postgresql+asyncpg://", 1)
        if value.startswith("postgresql://") and "+asyncpg" not in value:
            return value.replace("postgresql://", "postgresql+asyncpg://", 1)
        return value

    @property
    def is_postgres(self) -> bool:
        return self.DATABASE_URL.startswith("postgresql")

    @property
    def is_sqlite(self) -> bool:
        return self.DATABASE_URL.startswith("sqlite")

    @property
    def cors_origins(self) -> list[str]:
        origins = [o.strip() for o in self.FRONTEND_ORIGINS.split(",") if o.strip()]
        return origins

    @property
    def allowed_upload_types_set(self) -> set[str]:
        return {t.strip().lower() for t in self.ALLOWED_UPLOAD_TYPES.split(",") if t.strip()}

    @property
    def upload_path(self) -> Path:
        return Path(self.UPLOAD_DIR)

    @property
    def is_gemini_configured(self) -> bool:
        return bool(self.GEMINI_ENABLED and self.GEMINI_API_KEY.strip())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()


settings = get_settings()
