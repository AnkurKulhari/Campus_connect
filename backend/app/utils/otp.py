import hmac
import secrets
from app.core.config import settings


def generate_otp() -> str:
    return f"{secrets.randbelow(1000000):06d}"


def otp_verifier(purpose: str, email: str, otp: str) -> str:
    return hmac.digest(settings.SECRET_KEY.encode(), f"{purpose}:{email}:{otp}".encode(), "sha256").hex()
