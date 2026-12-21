import os
import secrets
from dotenv import load_dotenv

load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

_EPHEMERAL_DEV_SECRET = secrets.token_urlsafe(48)
_INSECURE_DEFAULTS = {
    "",
    "super-secret-key-change-in-prod",
    "super-secret-key-change-in-prod-replace-with-long-random-string",
    "changeme",
    "secret",
}


class Config:
    """Central configuration loaded from environment variables."""
    MONGODB_URI = os.getenv("MONGODB_URI", "mongodb://localhost:27017/neurocloak")
    REDIS_URL = os.getenv("REDIS_URL", os.getenv("RDB_URL", ""))
    ENV = os.getenv("NODE_ENV", os.getenv("FLASK_ENV", "development"))
    _raw_jwt_secret = (os.getenv("JWT_SECRET") or "").strip()
    JWT_SECRET = _raw_jwt_secret if _raw_jwt_secret else _EPHEMERAL_DEV_SECRET
    OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "")
    GEMINI_API_KEY = os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or ""
    FRONTEND_URL = os.getenv("FRONTEND_URL", "http://localhost:5173")
    PORT = int(os.getenv("PORT", "4000"))

    @classmethod
    def validate(cls):
        """Validate critical security constraints."""
        if cls.ENV == "production":
            if not cls._raw_jwt_secret or cls._raw_jwt_secret in _INSECURE_DEFAULTS or len(cls._raw_jwt_secret) < 32:
                raise ValueError(
                    "SECURITY ERROR: Production requires a strong JWT_SECRET environment variable (>= 32 chars)."
                )
