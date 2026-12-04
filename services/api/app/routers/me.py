from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models.user import Profile, User
from app.routers.auth import _clear_refresh_cookie
from app.schemas.auth import OnboardingRequest, UpdateMeRequest, UserOut

router = APIRouter(prefix="/me", tags=["profile"])


async def _get_or_create_profile(db: AsyncSession, user: User) -> Profile:
    result = await db.execute(select(Profile).where(Profile.user_id == user.id))
    profile = result.scalar_one_or_none()
    if profile is None:
        profile = Profile(user_id=user.id, subjects=[])
        db.add(profile)
        await db.flush()
    return profile


@router.get("", response_model=UserOut)
async def get_me(current_user: User = Depends(get_current_user)) -> User:
    """Return the authenticated user and their learning profile."""
    return current_user


@router.put("", response_model=UserOut)
async def update_me(
    payload: UpdateMeRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Update the authenticated user's name and/or profile fields."""
    if payload.name is not None:
        current_user.name = payload.name.strip()

    profile = await _get_or_create_profile(db, current_user)
    if payload.level is not None:
        profile.level = payload.level.strip()
    if payload.subjects is not None:
        profile.subjects = [s.strip() for s in payload.subjects if s.strip()]
    if payload.goals is not None:
        profile.goals = payload.goals.strip()
    if payload.preferred_format is not None:
        profile.preferred_format = payload.preferred_format
    if payload.daily_hours is not None:
        profile.daily_hours = payload.daily_hours

    await db.commit()
    await db.refresh(current_user, attribute_names=["profile"])
    return current_user


@router.post("/onboarding", response_model=UserOut)
async def complete_onboarding(
    payload: OnboardingRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> User:
    """Save onboarding quiz answers and mark onboarding as completed."""
    profile = await _get_or_create_profile(db, current_user)
    profile.level = payload.level.strip()
    profile.subjects = [s.strip() for s in payload.subjects if s.strip()]
    profile.goals = payload.goals.strip()
    profile.preferred_format = payload.preferred_format
    profile.daily_hours = payload.daily_hours
    profile.onboarding_completed = True

    await db.commit()
    await db.refresh(current_user, attribute_names=["profile"])
    return current_user


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def delete_me(
    response: Response,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> None:
    """Delete the authenticated user and all associated data."""
    await db.delete(current_user)
    await db.commit()
    _clear_refresh_cookie(response)
