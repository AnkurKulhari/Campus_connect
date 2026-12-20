import hmac
from datetime import datetime, timedelta, UTC
from fastapi import Request, HTTPException
from sqlalchemy import delete, func, select

from app.core.config import settings
from app.database.session import SessionLocal
from app.models.auth_attempt import AuthAttempt


def enforce_rate_limit(request: Request, action: str, max_requests: int, window_seconds: int) -> None:
    # Uvicorn resolves forwarded addresses only from explicitly configured proxies.
    ip = request.client.host if request.client else "unknown"
    digest = hmac.digest(settings.SECRET_KEY.encode(), f"limit:{action}:{ip}".encode(), "sha256")
    key = int.from_bytes(digest[:8], signed=True)
    # Keep failed attempts even if the request transaction rolls back.
    with SessionLocal.begin() as db:
        db.execute(select(func.pg_advisory_xact_lock(key)))
        now = datetime.now(UTC)
        db.execute(delete(AuthAttempt).where(AuthAttempt.expires_at <= now))
        deadlines = db.scalars(select(AuthAttempt.expires_at).where(AuthAttempt.bucket == key)
                               .order_by(AuthAttempt.expires_at).limit(max_requests)).all()
        if len(deadlines) == max_requests:
            retry = max(1, int((deadlines[0] - now).total_seconds()) + 1)
            raise HTTPException(429, f"Too many attempts. Retry in {retry} seconds.",
                                headers={"Retry-After": str(retry)})
        db.add(AuthAttempt(bucket=key, expires_at=now + timedelta(seconds=window_seconds)))
