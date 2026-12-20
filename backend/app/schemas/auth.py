from pydantic import BaseModel, EmailStr
from datetime import datetime
from typing import Literal
from pydantic import ConfigDict, Field, field_validator
from app.auth.validators import validate_email


class CollegeEmail(BaseModel):
    college_email: EmailStr

    @field_validator("college_email", mode="before")
    @classmethod
    def check_domain(cls, value):
        if isinstance(value, str):
            validate_email(value)
            return value.lower()
        raise ValueError("Provide a college email.")


class UserCreate(CollegeEmail):
    full_name: str = Field(min_length=2, max_length=100)
    username: str
    password: str
    gender: str | None = Field(None, max_length=20)
    roll_number: str = Field(pattern=r"^[0-9]{5,14}$")
    course: Literal["B.Tech", "MBA", "MCA", "M.Tech"]
    branch: str = Field(min_length=1, max_length=100)
    year: str
    is_year_back: bool = False
    is_alumni: bool = False
    id_card_url: str
    linkedin_url: str | None = Field(None, max_length=255)

class UserResponse(BaseModel):
    id: int
    full_name: str
    username: str
    college_email: EmailStr
    is_verified: bool
    gender: str | None = None
    created_at: datetime
    bio: str | None = None
    profile_picture: str | None = None
    roll_number: str | None = None
    course: str | None = None
    branch: str | None = None
    year: str | None = None
    is_year_back: bool = False
    is_alumni: bool = False
    is_id_verified: bool = False
    linkedin_url: str | None = None
    last_academic_verified_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)

class Token(BaseModel):
    access_token: str
    token_type: str

class VerifyEmailResponse(BaseModel):
    status: str
    verified: bool
    message: str
    access_token: str
    token_type: str
    user: UserResponse

class VerifyEmail(CollegeEmail):
    otp: str = Field(pattern=r"^[0-9]{6}$")

class ResendOTP(CollegeEmail):
    pass

class ForgotPassword(CollegeEmail):
    pass

class ResetPassword(CollegeEmail):
    otp: str = Field(pattern=r"^[0-9]{6}$")
    new_password: str

class ChangePassword(BaseModel):
    current_password: str
    new_password: str

class MessageResponse(BaseModel):
    message: str
