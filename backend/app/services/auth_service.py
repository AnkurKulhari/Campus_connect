from fastapi import HTTPException, Depends, BackgroundTasks
from app.schemas.auth import UserCreate, VerifyEmail, ResendOTP, ForgotPassword, ResetPassword, ChangePassword
from sqlalchemy.orm import Session
from app.database.session import get_db
from app.models.user import User
from app.auth.validators import validate_password, validate_username, validate_email, validate_standing, validate_link
from app.auth.security import verify_password, get_password_hash
from fastapi.security import OAuth2PasswordRequestForm
import secrets
from sqlalchemy import or_, delete, select, func
from sqlalchemy.exc import IntegrityError
from app.auth.jwt import create_access_token
from app.models.pending_registration import PendingRegistration
from app.models.password_reset import PasswordResetRequest
from app.utils.otp import generate_otp, otp_verifier
from datetime import datetime, timedelta, UTC
from app.utils.email import send_otp_email
from app.utils.moderation import assert_safe_content
from app.utils.id_cache import get_cached_id_card, pop_cached_id_card
from app.utils.cloudinary import upload_media_bytes

# Constants for brute-force and spam protection
MAX_OTP_ATTEMPTS = 5
OTP_RESEND_COOLDOWN_SECONDS = 60


def _check_otp(record, code: str, db: Session) -> None:
    registration = isinstance(record, PendingRegistration)
    purpose = "register" if registration else "reset"
    expired = record.otp_expires_at <= datetime.now(UTC)
    if not expired and secrets.compare_digest(record.otp, otp_verifier(purpose, record.college_email, code)):
        return
    record.failed_attempts += 1
    if expired or record.failed_attempts >= MAX_OTP_ATTEMPTS:
        if registration:
            pop_cached_id_card(record.id_card_url)
        db.delete(record)
        db.commit()
        raise HTTPException(400, "Code expired or attempt limit reached. Start again.")
    db.commit()
    raise HTTPException(400, "Incorrect verification code. Check your college email.")


def _check_cooldown(record):
    if record.last_otp_sent_at + timedelta(seconds=OTP_RESEND_COOLDOWN_SECONDS) > datetime.now(UTC):
        raise HTTPException(429, "Wait 60 seconds before requesting a new code.")


def _evidence(record):
    return get_cached_id_card(record.id_card_url, record.full_name, record.roll_number,
                              record.college_email, record.year, record.is_year_back)


def _enrollment_account(db: Session, email: str, username: str, roll: str) -> User | None:
    matches = db.scalars(select(User).where(or_(User.college_email == email, User.username == username,
                                                User.roll_number == roll)).limit(2).with_for_update()).all()
    if not matches:
        return None
    user = matches[0]
    if (len(matches) != 1 or user.college_email != email or user.username != username
            or not user.is_verified or (user.is_id_verified and not (user.id_card_url or "").startswith("temp_id_"))):
        raise HTTPException(400, "Email, roll number or username already registered.")
    return user


def register_user(user_data: UserCreate, background_tasks: BackgroundTasks, db: Session):
    email = user_data.college_email
    user_data.full_name = user_data.full_name.strip()
    user_data.username = user_data.username.strip().lower()
    validate_username(user_data.username)
    validate_password(user_data.password)
    validate_standing(email, user_data.roll_number, user_data.course, user_data.year, user_data.is_year_back)
    user_data.linkedin_url = validate_link(user_data.linkedin_url, "linkedin.com")
    for field in ("full_name", "username", "branch", "gender"):
        assert_safe_content(getattr(user_data, field), field.replace("_", " ").title())
    _evidence(user_data)
    existing = _enrollment_account(db, email, user_data.username, user_data.roll_number)
    if existing and not verify_password(user_data.password, existing.hashed_password):
        raise HTTPException(400, "Use your existing account password to finish ID verification.")
    now = datetime.now(UTC)
    pending = None
    for row in db.scalars(select(PendingRegistration).where(or_(
        PendingRegistration.college_email == email,
        PendingRegistration.username == user_data.username,
    )).order_by(PendingRegistration.id).with_for_update()):
        if row.college_email == email:
            _check_cooldown(row)
            pending = row
        elif row.otp_expires_at <= now:
            db.delete(row)
        else:
            raise HTTPException(400, "Username already taken.")
    db.flush()
    if pending is None:
        pending = PendingRegistration(college_email=email)
        db.add(pending)
    old_token = pending.id_card_url
    for field in ("full_name", "username", "gender", "roll_number", "course", "branch", "year",
                  "is_year_back", "id_card_url", "linkedin_url"):
        setattr(pending, field, getattr(user_data, field))
    pending.is_alumni = user_data.year == "Alumni"
    pending.hashed_password = existing.hashed_password if existing else get_password_hash(user_data.password)
    otp = generate_otp()
    pending.otp = otp_verifier("register", email, otp)
    pending.failed_attempts = 0
    pending.otp_expires_at = now + timedelta(minutes=10)
    pending.last_otp_sent_at = now
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(409, "Registration already in progress. Check your email.") from exc
    if old_token and old_token != user_data.id_card_url:
        pop_cached_id_card(old_token)
    background_tasks.add_task(send_otp_email, email, otp)
    return {"message": "Check your college email for a verification code."}


def login_user(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    identifier = form_data.username.lower()
    if "@" in identifier:
        validate_email(identifier)
    matches = db.scalars(select(User).where(or_(
        User.username == identifier, User.college_email == identifier, User.roll_number == identifier,
    )).limit(2)).all()
    if len(matches) != 1 or not verify_password(form_data.password, matches[0].hashed_password):
        raise HTTPException(401, "Invalid credentials. Try your college email and password.")
    user = matches[0]
    validate_email(user.college_email)
    if not user.is_verified:
        raise HTTPException(403, "Please verify your college email before logging in.")
    if not user.is_id_verified or (user.id_card_url or "").startswith("temp_id_"):
        raise HTTPException(403, "Finish ID verification on Register with your existing username, email and password.")
    return {"access_token": create_access_token(user), "token_type": "bearer"}


def _pending(email: str, db: Session):
    pending = db.scalar(select(PendingRegistration).where(
        PendingRegistration.college_email == email).with_for_update())
    if not pending:
        raise HTTPException(400, "Registration unavailable. Please register again.")
    return pending


def verify_email_service(verify_data: VerifyEmail, db: Session):
    pending = _pending(verify_data.college_email, db)
    _check_otp(pending, verify_data.otp, db)
    validate_standing(pending.college_email, pending.roll_number, pending.course,
                      pending.year, pending.is_year_back)
    # Two enrollment addresses (ERP and roll) must not activate the same student twice.
    if db.get_bind().dialect.name == "postgresql":
        db.execute(select(func.pg_advisory_xact_lock(int(pending.roll_number))))
    user = _enrollment_account(db, pending.college_email, pending.username, pending.roll_number)
    if user and user.hashed_password != pending.hashed_password:
        raise HTTPException(400, "Password changed. Please register again.")
    token = pending.id_card_url
    cached = _evidence(pending)
    asset = upload_media_bytes(cached["bytes"], token)
    if user is None:
        user = User(username=pending.username, college_email=pending.college_email,
                    hashed_password=pending.hashed_password, is_verified=True)
        db.add(user)
    for field in ("full_name", "gender", "roll_number", "course", "branch", "year",
                  "is_year_back", "is_alumni", "linkedin_url"):
        setattr(user, field, getattr(pending, field))
    user.id_card_url = asset
    user.is_id_verified = True
    user.last_academic_verified_at = datetime.now(UTC)
    db.delete(pending)
    db.commit()
    pop_cached_id_card(token)
    return {"status": "success", "verified": True, "message": "Email verified successfully.",
            "access_token": create_access_token(user), "token_type": "bearer", "user": user}


def resend_otp_service(resend_data: ResendOTP, background_tasks: BackgroundTasks, db: Session):
    email = resend_data.college_email
    pending = _pending(email, db)
    _check_cooldown(pending)
    if pending.otp_expires_at <= datetime.now(UTC):
        raise HTTPException(400, "Registration expired. Please register again.")
    _evidence(pending)
    otp = generate_otp()
    pending.otp = otp_verifier("register", email, otp)
    pending.last_otp_sent_at = datetime.now(UTC)
    db.commit()
    background_tasks.add_task(send_otp_email, email, otp)
    return {"message": "Check your college email. The original registration deadline still applies."}


def forgot_password_service(forgot_data: ForgotPassword, background_tasks: BackgroundTasks, db: Session):
    email = forgot_data.college_email
    response = {"message": "If registered, check your college email for a password reset code."}
    user = db.scalar(select(User).where(User.college_email == email).with_for_update())
    if not user:
        return response
    record = db.scalar(select(PasswordResetRequest).where(
        PasswordResetRequest.college_email == email).with_for_update())
    now = datetime.now(UTC)
    if record and record.last_otp_sent_at + timedelta(seconds=OTP_RESEND_COOLDOWN_SECONDS) > now:
        return response
    if not record:
        record = PasswordResetRequest(college_email=email)
        db.add(record)
    otp = generate_otp()
    record.otp = otp_verifier("reset", email, otp)
    record.last_otp_sent_at = now
    record.otp_expires_at = now + timedelta(minutes=10)
    record.failed_attempts = 0
    db.commit()
    background_tasks.add_task(send_otp_email, email, otp)
    return response


def _replace_password(user: User, new_password: str, db: Session):
    validate_password(new_password)
    user.hashed_password = get_password_hash(new_password)
    user.session_version += 1
    db.execute(delete(PasswordResetRequest).where(PasswordResetRequest.college_email == user.college_email))
    db.commit()


def reset_password_service(reset_data: ResetPassword, db: Session):
    email = reset_data.college_email
    user = db.scalar(select(User).where(User.college_email == email).with_for_update())
    record = db.scalar(select(PasswordResetRequest).where(
        PasswordResetRequest.college_email == email).with_for_update())
    if not record or not user:
        raise HTTPException(400, "Invalid or expired code. Request a new code.")
    _check_otp(record, reset_data.otp, db)
    _replace_password(user, reset_data.new_password, db)
    return {"message": "Password reset. Sign in with your new password."}


def change_password_service(change_data: ChangePassword, current_user: User, db: Session):
    db.refresh(current_user, with_for_update=True)
    if not verify_password(change_data.current_password, current_user.hashed_password):
        raise HTTPException(400, "Current password is incorrect.")
    if change_data.current_password == change_data.new_password:
        raise HTTPException(400, "New password must differ from your current password.")
    _replace_password(current_user, change_data.new_password, db)
    return {"message": "Password changed. Please sign in again."}
