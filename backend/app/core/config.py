from typing import Literal
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql://postgres:postgres@localhost:5432/campus_connect"

    SECRET_KEY: str = Field(min_length=32, repr=False)

    @field_validator("SECRET_KEY")
    @classmethod
    def require_secret(cls, value: str) -> str:
        if len(value.strip()) < 32 or value.startswith(("your-super-", "campus-connect-production-secret-")):
            raise ValueError("Set a fresh random SECRET_KEY.")
        return value

    ALGORITHM: Literal["HS256"] = "HS256"

    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080  # 7 days

    SMTP_USERNAME: str = ""

    RESEND_API_KEY: str = ""
    RESEND_FROM_EMAIL: str = "onboarding@resend.dev"
    BREVO_API_KEY: str = ""

    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""

    # Comma-separated allowed origins (e.g. "https://campusconnect.vercel.app,http://localhost:3000")
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]

    @property
    def normalized_database_url(self) -> str:
        import re
        url = self.DATABASE_URL
        if url.startswith("postgres://"):
            url = url.replace("postgres://", "postgresql://", 1)
        # Automatically redirect Supabase pooler from port 5432 (Session Mode, max 15 clients)
        # to port 6543 (Transaction Mode) to eliminate EMAXCONNSESSION errors under concurrency
        if "pooler.supabase.com" in url:
            if ":5432" in url:
                url = url.replace(":5432", ":6543")
            elif ":6543" not in url:
                url = re.sub(r"(pooler\.supabase\.com)(?=[/?]|$)", r"\1:6543", url)
        return url

    model_config = SettingsConfigDict(
        env_file=".env",
        hide_input_in_errors=True,
        extra="ignore"
    )


settings = Settings()
