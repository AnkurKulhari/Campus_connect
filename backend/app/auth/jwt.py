from datetime import datetime, timedelta, UTC
from fastapi import HTTPException, Depends, Request, Response
from fastapi.security import OAuth2PasswordBearer
from jose import jwt, JWTError
from sqlalchemy.orm import Session

from app.core.config import settings
from app.database.session import get_db
from app.models.user import User
from app.auth.validators import validate_email

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login", auto_error=False)


def create_access_token(user: User) -> str:
    expire = datetime.now(UTC) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    return jwt.encode({"sub": str(user.id), "ver": user.session_version, "exp": expire},
                      settings.SECRET_KEY, settings.ALGORITHM)


def browser_session(request: Request, response: Response, result: dict) -> dict:
    if request.headers.get("X-Campus-Client") == "web":
        response.set_cookie("cc_session", result["access_token"], httponly=True, samesite="strict",
                            secure=not request.headers.get("origin", "").startswith(("http://localhost:", "http://127.0.0.1:")),
                            max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60, path="/api/proxy")
    return result


def get_current_user(request: Request, token: str | None = Depends(oauth2_scheme), db: Session = Depends(get_db)):
    # Only same-origin web requests or explicitly allowed CORS clients can set this header.
    if not token and request.headers.get("X-Campus-Client") == "web":
        token = request.cookies.get("cc_session")
    if not token:
        raise HTTPException(401, "Sign in to continue.")
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM],
                             options={"require_exp": True, "require_sub": True})
        user_id = int(payload["sub"])
    except (JWTError, ValueError, TypeError) as exc:
        raise HTTPException(401, "Session expired. Please sign in again.") from exc
    user = db.get(User, user_id)
    if (not user or not user.is_verified or not user.is_id_verified
            or (user.id_card_url or "").startswith("temp_id_") or payload.get("ver") != user.session_version):
        raise HTTPException(401, "Session expired. Please sign in again.")
    validate_email(user.college_email)
    return user
