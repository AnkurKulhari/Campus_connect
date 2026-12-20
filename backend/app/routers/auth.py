from fastapi import APIRouter, Depends, BackgroundTasks, HTTPException, Request, Response
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartException, MultiPartParser
from starlette.concurrency import run_in_threadpool
from app.auth.validators import validate_email
from app.database.session import get_db
from sqlalchemy.orm import Session
from app.schemas.auth import (
    UserCreate, Token, MessageResponse, VerifyEmail, VerifyEmailResponse, UserResponse,
    ResendOTP, ForgotPassword, ResetPassword, ChangePassword
)
from app.models.user import User
from app.auth.jwt import get_current_user, browser_session
from fastapi.security import OAuth2PasswordRequestForm
from app.utils.cloudinary import ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE_MB
from app.utils.moderation import assert_safe_content, assert_safe_image
from app.utils.id_verification import verify_id_card_name
from app.utils.id_cache import store_cached_id_card
from app.utils.rate_limiter import enforce_rate_limit
from app.services.auth_service import (
    register_user, login_user, verify_email_service,
    resend_otp_service, forgot_password_service,
    reset_password_service, change_password_service
)

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/upload-id-card")
async def upload_id_card(request: Request):
    await run_in_threadpool(enforce_rate_limit, request, "upload_id_card", 8, 300)
    limit = MAX_IMAGE_SIZE_MB * 1024 * 1024

    async def bounded_stream():
        received = 0
        async for chunk in request.stream():
            received += len(chunk)
            if received > limit + 16384:
                raise MultiPartException("ID upload exceeds 10 MB.")
            yield chunk

    if not request.headers.get("content-type", "").startswith("multipart/form-data"):
        raise HTTPException(400, "Choose a photo of your ID or receipt.")
    parser = MultiPartParser(request.headers, bounded_stream(), max_files=1, max_fields=5, max_part_size=256)
    parser.spool_max_size = limit + 16384
    try:
        form = await parser.parse()
    except (MultiPartException, ValueError) as exc:
        raise HTTPException(400, "Upload one valid ID photo up to 10 MB.") from exc
    try:
        file = form.get("file")
        name, roll, email, year = (form.get(key) for key in ("full_name", "roll_number", "college_email", "year"))
        if not all(isinstance(field, str) and field.strip() for field in (name, roll, email, year)):
            raise HTTPException(400, "Provide your full name, roll number, college email and year.")
        year_back = form.get("is_year_back") == "true"
        validate_email(email)
        validate_email(f"{roll}@ipec.org.in")
        if not isinstance(file, UploadFile) or file.content_type not in ALLOWED_IMAGE_TYPES or not file.size or file.size > limit:
            raise HTTPException(400, "Choose a valid ID photo up to 10 MB.")
        assert_safe_content(name, "Full name")
        contents = await file.read()
    finally:
        await form.close()
    await run_in_threadpool(assert_safe_image, contents, "College ID Card")
    valid, reason = await run_in_threadpool(verify_id_card_name, contents, name, roll, email.split("@")[0], year, year_back)
    if not valid:
        raise HTTPException(400, reason)
    token = store_cached_id_card(contents, name, roll, email.lower(), year, year_back)
    return {"temp_token": token, "id_card_url": token}


@router.post("/register", response_model=MessageResponse)
def register(
    request: Request,
    user_data: UserCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    enforce_rate_limit(request, "register", max_requests=10, window_seconds=600)
    return register_user(user_data, background_tasks, db)


@router.post("/login", response_model=Token)
def login(
    request: Request,
    response: Response,
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_db)
):
    enforce_rate_limit(request, "login", max_requests=20, window_seconds=300)
    return browser_session(request, response, login_user(form_data, db))


@router.get("/me", response_model=UserResponse)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.post("/verify-email", response_model=VerifyEmailResponse)
def verify_email(
    request: Request,
    response: Response,
    verify_data: VerifyEmail,
    db: Session = Depends(get_db)
):
    enforce_rate_limit(request, "verify_email", max_requests=15, window_seconds=300)
    return browser_session(request, response, verify_email_service(verify_data, db))


@router.post("/resend-otp", response_model=MessageResponse)
def resend_otp(
    request: Request,
    resend_data: ResendOTP,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    enforce_rate_limit(request, "resend_otp", max_requests=5, window_seconds=600)
    return resend_otp_service(resend_data, background_tasks, db)


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(
    request: Request,
    forgot_data: ForgotPassword,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db)
):
    enforce_rate_limit(request, "forgot_password", max_requests=5, window_seconds=600)
    return forgot_password_service(forgot_data, background_tasks, db)


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(
    request: Request,
    reset_data: ResetPassword,
    db: Session = Depends(get_db)
):
    enforce_rate_limit(request, "reset_password", max_requests=10, window_seconds=600)
    return reset_password_service(reset_data, db)


@router.post("/change-password", response_model=MessageResponse)
def change_password(
    change_data: ChangePassword,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return change_password_service(change_data, current_user, db)


@router.post("/logout", response_model=MessageResponse)
def logout(request: Request, response: Response):
    if request.headers.get("X-Campus-Client") != "web":
        raise HTTPException(403, "Use the campus app to sign out.")
    response.delete_cookie("cc_session", path="/api/proxy", httponly=True)
    return {"message": "Signed out."}
