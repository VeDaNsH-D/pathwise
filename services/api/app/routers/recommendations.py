from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models.features import Interaction, Resource
from app.models.user import User
from app.schemas.recommendations import InteractionCreate, InteractionOut, ResourceOut
from app.services.recommender.service import get_recommendations

router = APIRouter(tags=["recommendations"])


@router.get("/recommendations", response_model=list[ResourceOut])
async def list_recommendations(
    topic: str = Query(default="", max_length=200),
    free: str = Query(default="all", pattern="^(all|free|paid)$"),
    level: str | None = Query(default=None, max_length=50),
    max_duration: int | None = Query(default=None, gt=0),
    language: str | None = Query(default=None, max_length=20),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[ResourceOut]:
    """Return personalized YouTube + curated course recommendations."""
    return await get_recommendations(
        db,
        user=current_user,
        topic=topic,
        free_filter=free,
        level=level,
        max_duration=max_duration,
        language=language,
    )


@router.post(
    "/interactions",
    response_model=InteractionOut,
    status_code=status.HTTP_201_CREATED,
)
async def record_interaction(
    payload: InteractionCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Interaction:
    """Record a student's interaction (view, click, save, like, dislike) with a resource."""
    res = await db.execute(select(Resource.id).where(Resource.id == payload.resource_id))
    if res.scalar_one_or_none() is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Resource not found",
        )

    interaction = Interaction(
        user_id=current_user.id,
        resource_id=payload.resource_id,
        action=payload.action,
    )
    db.add(interaction)
    await db.commit()
    await db.refresh(interaction)
    return interaction
