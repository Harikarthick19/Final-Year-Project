from __future__ import annotations

import os
from pathlib import Path
from functools import lru_cache


BASE_DIR = Path(__file__).resolve().parent.parent


class Settings:
    def __init__(self) -> None:
        self.app_name: str = os.getenv("LOGICORE_APP_NAME", "LogiCore API")
        self.environment: str = os.getenv("LOGICORE_ENV", "development")
        default_db = f"sqlite:///{(BASE_DIR / 'logicore.db').as_posix()}"
        self.database_url: str = os.getenv("DATABASE_URL", default_db)
        self.jwt_secret: str = os.getenv(
            "LOGICORE_JWT_SECRET",
            "dev-only-change-in-production-logicore-secret-key-2026",
        )
        self.jwt_algorithm: str = "HS256"
        self.session_ttl_minutes: int = int(os.getenv("SESSION_TTL_MINUTES", "480"))
        self.invite_ttl_hours: int = int(os.getenv("INVITE_TTL_HOURS", "48"))
        self.otp_ttl_seconds: int = int(os.getenv("OTP_TTL_SECONDS", "300"))
        self.otp_max_attempts: int = int(os.getenv("OTP_MAX_ATTEMPTS", "5"))
        self.otp_resend_cooldown_seconds: int = int(
            os.getenv("OTP_RESEND_COOLDOWN_SECONDS", "30")
        )
        self.tracking_link_ttl_seconds: int = int(
            os.getenv("TRACKING_LINK_TTL_SECONDS", "43200")
        )
        self.webhook_signing_secret: str = os.getenv(
            "WEBHOOK_SIGNING_SECRET", "dev-webhook-hmac-secret"
        )
        self.cors_origins: list[str] = [
            o.strip()
            for o in os.getenv(
                "CORS_ORIGINS",
                "http://localhost:3000,http://127.0.0.1:3000,https://localhost:3443,https://127.0.0.1:3443",
            ).split(",")
            if o.strip()
        ]
        self.cors_origin_regex: str = os.getenv(
            "CORS_ORIGIN_REGEX",
            r"^https?://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|.*\.trycloudflare\.com|.*\.ngrok-free\.app)(:\d+)?$",
        )
        self.voice_call_ring_timeout_seconds: int = int(
            os.getenv("VOICE_CALL_RING_TIMEOUT_SECONDS", "45")
        )
        self.pairing_ttl_seconds: int = int(
            os.getenv("VOICE_PAIRING_TTL_SECONDS", "900")
        )
        self.device_session_ttl_seconds: int = int(
            os.getenv("VOICE_DEVICE_SESSION_TTL_SECONDS", "43200")
        )
        self.ollama_base_url: str = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
        self.ollama_model: str = os.getenv("OLLAMA_MODEL", "llama3.1:8b")


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    return Settings()
