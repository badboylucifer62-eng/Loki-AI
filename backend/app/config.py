from functools import lru_cache
import secrets
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file='.env', env_file_encoding='utf-8', extra='ignore')

    APP_NAME: str = 'LOKI AI Backend'
    ENVIRONMENT: str = 'development'
    DEBUG: bool = False

    DATABASE_URL: str = 'postgresql+asyncpg://loki:loki@postgres:5432/loki_ai'
    DATABASE_SYNC_URL: str = 'postgresql+psycopg2://loki:loki@postgres:5432/loki_ai'

    GEMINI_API_KEY: str = ''
    GEMINI_TEXT_MODEL: str = 'gemini-4-hydrogen'
    GEMINI_LIVE_MODEL: str = 'gemini-4-live'
    GEMINI_TTS_MODEL: str = 'gemini-3.8-flash-lite-tts'

    JWT_SECRET_KEY: str = secrets.token_urlsafe(48)
    JWT_ALGORITHM: str = 'HS256'
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24

    FIREBASE_PROJECT_ID: str = ''
    CORS_ORIGINS: str = 'http://localhost:3000,http://localhost:5173'
    RATE_LIMIT_PER_MINUTE: int = 90


@lru_cache
def get_settings() -> Settings:
    return Settings()
