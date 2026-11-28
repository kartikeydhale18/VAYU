import os
from pathlib import Path
from typing import List, Union
from pydantic import AnyHttpUrl, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class Settings(BaseSettings):
    """Application configuration loaded from environment or .env file."""

    PROJECT_NAME: str = "VAYU - Urban Air Quality Assistant"
    API_V1_STR: str = "/api/v1"
    
    # Database: PostgreSQL with asyncpg as defined in SRS.md
    DATABASE_URL: str = "postgresql+asyncpg://postgres:postgres@localhost:5432/vayu"
    
    # Authentication & Security
    JWT_SECRET_KEY: str = "vayu_super_secret_jwt_key_for_development_purposes_only_32_chars"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080  # 7 days
    
    # CORS
    CORS_ORIGINS: List[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
    ]
    
    # External APIs & Dual-LLM Configuration
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.1-flash-lite"
    GROQ_API_KEY: str = ""
    GROQ_CRITIC_MODEL: str = "qwen/qwen3.8-27b"
    GROQ_FALLBACK_MODEL: str = "qwen/qwen3.8-27b"
    OPEN_METEO_AQI_URL: str = "https://air-quality-api.open-meteo.com/v1/air-quality"
    OPEN_METEO_TIMEOUT_SECONDS: float = 5.0
    AQI_CACHE_TTL_MINUTES: int = 45
    DEMO_SMOG_ENABLED: bool = True
    
    model_config = SettingsConfigDict(
        env_file=str(_ENV_FILE),
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )


settings = Settings()
