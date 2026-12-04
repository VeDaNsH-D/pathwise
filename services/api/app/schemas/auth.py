import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field

PreferredFormat = Literal["video", "reading", "practice", "mixed"]


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    name: str = Field(min_length=1, max_length=255)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int


class ProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    level: str | None = None
    subjects: list[str] = Field(default_factory=list)
    goals: str | None = None
    preferred_format: str | None = None
    daily_hours: float | None = None
    onboarding_completed: bool = False


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: EmailStr
    name: str
    created_at: datetime
    profile: ProfileOut | None = None


class UpdateMeRequest(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=255)
    level: str | None = Field(default=None, max_length=100)
    subjects: list[str] | None = Field(default=None, max_length=20)
    goals: str | None = Field(default=None, max_length=2000)
    preferred_format: PreferredFormat | None = None
    daily_hours: float | None = Field(default=None, gt=0, le=24)


class OnboardingRequest(BaseModel):
    level: str = Field(min_length=1, max_length=100)
    subjects: list[str] = Field(min_length=1, max_length=20)
    goals: str = Field(min_length=1, max_length=2000)
    preferred_format: PreferredFormat
    daily_hours: float = Field(gt=0, le=24)
