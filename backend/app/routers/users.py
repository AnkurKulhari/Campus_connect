from fastapi import APIRouter, Depends, Query, UploadFile, File
from sqlalchemy.orm import Session

from app.schemas.user import (
    UserProfileResponse, UserProfileUpdate, SelfProfile,
    PaginatedAlumniResponse, PaginatedUserSearchResponse
)
from app.schemas.follow import (
    FollowToggleResponse,
    PaginatedFollowUsersResponse,
    FollowerRemoveResponse,
)
from app.models.user import User
from app.services.user_service import (
    get_my_profile, update_my_profile, get_user_profile,
    update_avatar, remove_avatar, get_alumni_circle, search_users, get_suggested_users
)
from app.services.follow_service import (
    toggle_follow,
    get_followers,
    get_following,
    remove_follower,
)
from app.auth.jwt import get_current_user
from app.database.session import get_db

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=SelfProfile)
def get_current_user_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_my_profile(current_user, db)


@router.patch("/me", response_model=SelfProfile)
def update_current_user_profile(
    profile_data: UserProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return update_my_profile(current_user, profile_data, db)


@router.post("/me/avatar", response_model=SelfProfile)
def upload_profile_picture(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Upload a new profile picture to Cloudinary and update current user."""
    return update_avatar(file, current_user, db)


@router.delete("/me/avatar", response_model=SelfProfile)
def delete_profile_picture(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove current user's profile picture and revert to default initials."""
    return remove_avatar(current_user, db)


@router.get("/alumni/circle", response_model=PaginatedAlumniResponse)
def get_alumni_directory(
    search: str | None = Query(default=None),
    branch: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Retrieve alumni circle directory with optional search and branch filter."""
    return get_alumni_circle(search, branch, page, page_size, current_user.id, db)


@router.get("/search", response_model=PaginatedUserSearchResponse)
def search_students(
    q: str | None = Query(default=None),
    role: str | None = Query(default="all"),
    branch: str | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Search students and alumni by name, username, branch, course, or bio."""
    return search_users(q, role, branch, page, page_size, current_user.id, db)


@router.get("/suggestions", response_model=list[UserProfileResponse])
def get_suggestions(
    limit: int = Query(default=6, ge=1, le=20),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Get suggested peers/seniors from campus to connect with."""
    return get_suggested_users(current_user.id, limit, db)


@router.get("/{username}", response_model=SelfProfile | UserProfileResponse)
def get_public_profile(
    username: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return get_user_profile(username, current_user.id, db)


# ── Follows ──────────────────────────────────────────────────────────────────

@router.post("/{username}/follow", response_model=FollowToggleResponse)
def follow_user(
    username: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Toggle follow/unfollow a user."""
    return toggle_follow(username, current_user, db)


@router.get("/{username}/followers", response_model=PaginatedFollowUsersResponse)
def list_followers(
    username: str,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List users following this user."""
    return get_followers(username, page, page_size, current_user.id, db)


@router.get("/{username}/following", response_model=PaginatedFollowUsersResponse)
def list_following(
    username: str,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List users this user is following."""
    return get_following(username, page, page_size, current_user.id, db)


@router.delete("/{username}/follower", response_model=FollowerRemoveResponse)
@router.delete("/followers/{username}", response_model=FollowerRemoveResponse)
def remove_follower_route(
    username: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove a student from following the current user."""
    return remove_follower(username, current_user, db)
