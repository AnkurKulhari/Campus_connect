from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session
from sqlalchemy import select, func, or_

from app.models.user import User
from app.models.post import Post
from app.models.follow import Follow
from app.schemas.user import UserProfileUpdate
from app.utils.cloudinary import upload_media, ALLOWED_IMAGE_TYPES
from app.utils.moderation import assert_safe_content
from app.auth.validators import validate_link


def _profiles(users: list[User], viewer: int, db: Session) -> list[dict]:
    if not users:
        return []
    stats = select(
        User.id,
        select(func.count(Post.id)).where(Post.user_id == User.id, Post.is_hidden.is_(False)).scalar_subquery(),
        select(func.count(Follow.id)).where(Follow.following_id == User.id).scalar_subquery(),
        select(func.count(Follow.id)).where(Follow.follower_id == User.id).scalar_subquery(),
        select(Follow.id).where(Follow.follower_id == viewer, Follow.following_id == User.id).exists(),
        select(Follow.id).where(Follow.following_id == viewer, Follow.follower_id == User.id).exists(),
    ).where(User.id.in_([u.id for u in users]))
    counts = {uid: values for uid, *values in db.execute(stats)}
    profiles = []
    for user in users:
        posts, followers, following, follows, followed_by = counts[user.id]
        profile = {field: getattr(user, field) for field in (
            "id", "username", "full_name", "bio", "profile_picture", "gender", "course", "branch",
            "year", "is_alumni", "is_id_verified", "linkedin_url", "last_academic_verified_at", "created_at",
        )}
        profile.update(posts_count=posts, followers_count=followers, following_count=following,
                       is_following=follows, is_followed_by=followed_by, is_self=viewer == user.id)
        if viewer == user.id:
            profile.update(is_year_back=user.is_year_back, roll_number=user.roll_number)
        profiles.append(profile)
    return profiles


def get_my_profile(current_user: User, db: Session) -> dict:
    return _profiles([current_user], current_user.id, db)[0]


def update_my_profile(current_user: User, profile_data: UserProfileUpdate, db: Session) -> dict:
    # 1. Full name integrity check: Locked once ID verified to prevent spoofing verified identities
    if profile_data.full_name is not None:
        new_name = profile_data.full_name.strip()
        if not new_name:
            raise HTTPException(status_code=400, detail="Full name cannot be empty.")

        if new_name != current_user.full_name:
            if current_user.is_id_verified:
                raise HTTPException(
                    status_code=400,
                    detail=(
                        "Your full name is verified against your official college ID card and cannot be modified. "
                        "Contact campus administration for official name correction requests."
                    )
                )
            assert_safe_content(new_name, "Full name")
            current_user.full_name = new_name

    # 2. Bio content safety check
    if "bio" in profile_data.model_fields_set:
        clean_bio = (profile_data.bio or "").strip()
        if clean_bio:
            assert_safe_content(clean_bio, "Bio")
        current_user.bio = clean_bio or None

    # 3. Update permitted personal fields only (academic credentials like course and year are strictly immutable)
    if "gender" in profile_data.model_fields_set:
        assert_safe_content(profile_data.gender, "Gender")
        current_user.gender = profile_data.gender
    if "linkedin_url" in profile_data.model_fields_set:
        current_user.linkedin_url = validate_link(profile_data.linkedin_url, "linkedin.com")

    db.commit()
    db.refresh(current_user)
    return _profiles([current_user], current_user.id, db)[0]


def update_avatar(file: UploadFile, current_user: User, db: Session) -> dict:
    if file.content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid image type '{file.content_type}'. Must be JPEG, PNG, WEBP, or GIF."
        )

    uploaded = upload_media(file, folder="campusconnect/avatars")
    current_user.profile_picture = uploaded["url"]

    db.commit()
    db.refresh(current_user)
    return _profiles([current_user], current_user.id, db)[0]


def remove_avatar(current_user: User, db: Session) -> dict:
    """Remove current user's profile picture, reverting to default initial avatar."""
    current_user.profile_picture = None
    db.commit()
    db.refresh(current_user)
    return _profiles([current_user], current_user.id, db)[0]


def get_user_profile(username: str, current_user_id: int, db: Session) -> dict:
    user = db.scalar(select(User).where(User.username == username))
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    return _profiles([user], current_user_id, db)[0]


def get_alumni_circle(
    search: str | None,
    branch: str | None,
    page: int,
    page_size: int,
    current_user_id: int,
    db: Session,
) -> dict:
    """Retrieve verified and registered Alumni for the Alumni Circle tab."""
    query = select(User).where(
        or_(
            User.is_alumni == True,
            User.year == "Alumni"
        )
    )

    if search:
        search_filter = f"%{search.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(User.full_name).ilike(search_filter),
                func.lower(User.username).ilike(search_filter),
                func.lower(User.bio).ilike(search_filter),
            )
        )

    if branch and branch != "All":
        query = query.where(User.branch.ilike(f"%{branch.strip()}%"))

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    offset = (page - 1) * page_size
    alumni_users = db.scalars(
        query.order_by(User.created_at.desc()).offset(offset).limit(page_size)
    ).all()

    alumni_profiles = _profiles(alumni_users, current_user_id, db)

    return {
        "alumni": alumni_profiles,
        "total": total,
        "page": page,
        "page_size": page_size,
        "has_next": (offset + len(alumni_users)) < total,
    }


def search_users(
    query_str: str | None,
    role: str | None,
    branch: str | None,
    page: int,
    page_size: int,
    current_user_id: int,
    db: Session,
) -> dict:
    """Search registered students and alumni across name, username, branch, and bio."""
    query = select(User).where(User.is_verified == True)

    if query_str and query_str.strip():
        term = f"%{query_str.strip().lower()}%"
        query = query.where(
            or_(
                func.lower(User.full_name).ilike(term),
                func.lower(User.username).ilike(term),
                func.lower(User.branch).ilike(term),
                func.lower(User.course).ilike(term),
                func.lower(User.bio).ilike(term),
                func.lower(User.year).ilike(term),
            )
        )

    if role == "students":
        query = query.where(
            User.is_alumni == False,
            or_(User.year == None, User.year != "Alumni")
        )
    elif role == "alumni":
        query = query.where(
            or_(User.is_alumni == True, User.year == "Alumni")
        )

    if branch and branch != "All":
        query = query.where(User.branch.ilike(f"%{branch.strip()}%"))

    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    offset = (page - 1) * page_size
    matched_users = db.scalars(
        query.order_by(User.is_id_verified.desc(), User.created_at.desc())
        .offset(offset)
        .limit(page_size)
    ).all()

    user_profiles = _profiles(matched_users, current_user_id, db)

    return {
        "users": user_profiles,
        "total": total,
        "page": page,
        "page_size": page_size,
        "has_next": (offset + len(matched_users)) < total,
    }


def get_suggested_users(current_user_id: int, limit: int, db: Session) -> list[dict]:
    """Return top suggested peers/seniors from campus that current user is not yet following."""
    following_ids_subq = (
        select(Follow.following_id).where(Follow.follower_id == current_user_id)
    )

    suggested = db.scalars(
        select(User)
        .where(
            User.id != current_user_id,
            User.is_verified == True,
            User.id.not_in(following_ids_subq),
        )
        .order_by(User.is_id_verified.desc(), User.created_at.desc())
        .limit(limit)
    ).all()

    return _profiles(suggested, current_user_id, db)
