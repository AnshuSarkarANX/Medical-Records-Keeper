from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "Medical Record Keeper API"
    environment: str = "development"
    demo_mode: bool = True

    database_url: str = "postgresql+asyncpg://medrec:medrec@localhost:5432/medrec"
    session_secret: str = "dev-session-secret-change-me"
    otp_hmac_secret: str = "dev-otp-secret-change-me"
    frontend_url: str = "http://localhost:3000"
    frontend_urls: str | None = None

    api_prefix: str = "/api/v1"

    patient_session_days: int = 30
    staff_session_hours: int = 12

    otp_ttl_minutes: int = 5
    otp_max_attempts: int = 5
    otp_resend_seconds: int = 60
    otp_ip_hourly_limit: int = 20

    consent_code_ttl_minutes: int = 10
    consent_code_max_attempts: int = 5

    cookie_secure: bool = False

    @property
    def sync_database_url(self) -> str:
        """Sync URL used by Alembic.

        One DATABASE_URL serves both the async app and sync migrations.
        asyncpg uses ``ssl=require``; libpq/psycopg uses ``sslmode=require``.
        Translate the former so a Supabase URL works for both without needing
        a second connection string to keep in sync.
        """
        url = make_url(self.database_url)
        query = dict(url.query)
        if "ssl" in query:
            value = str(query.pop("ssl")).lower()
            ssl_values = {"1", "true", "require", "verify-ca", "verify-full"}
            query["sslmode"] = "require" if value in ssl_values else value
        url = url.set(
            drivername=url.drivername.replace("+asyncpg", "+psycopg"),
            query=query,
        )
        return url.render_as_string(hide_password=False)

    @property
    def allowed_origins(self) -> tuple[str, ...]:
        """Return the configured frontend origins for CORS and origin checks.

        FRONTEND_URLS takes a comma-separated list and takes precedence over
        the legacy single-value FRONTEND_URL setting.
        """
        raw_origins = self.frontend_urls if self.frontend_urls else self.frontend_url
        return tuple(
            origin.strip().rstrip("/")
            for origin in raw_origins.split(",")
            if origin.strip()
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
