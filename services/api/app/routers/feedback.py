import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models.feedback import Feedback
from app.models.rag import Conversation, Message
from app.models.user import User
from app.schemas.feedback import FeedbackCreate, FeedbackOut

router = APIRouter(prefix="/feedback", tags=["feedback"])


@router.post("", response_model=FeedbackOut, status_code=status.HTTP_201_CREATED)
async def submit_feedback(
    payload: FeedbackCreate,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Feedback:
    """Submit per-answer, per-recommendation, or global product feedback."""
    if payload.target_type == "message":
        if payload.target_id is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="target_id is required for message feedback",
            )
        msg_check = await db.execute(
            select(Message.id)
            .join(Conversation, Conversation.id == Message.conversation_id)
            .where(
                Message.id == payload.target_id,
                Conversation.user_id == current_user.id,
            )
        )
        if msg_check.scalar_one_or_none() is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Target message not found",
            )

    record = Feedback(
        user_id=current_user.id,
        target_type=payload.target_type,
        target_id=payload.target_id,
        rating=payload.rating,
        tags=list(payload.tags),
        comment=payload.comment.strip() if payload.comment else None,
    )
    db.add(record)
    await db.commit()
    await db.refresh(record)
    return record


@router.get("", response_model=list[FeedbackOut])
async def list_my_feedback(
    target_type: str | None = None,
    target_id: uuid.UUID | None = None,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[Feedback]:
    """List feedback submitted by the authenticated user."""
    stmt = select(Feedback).where(Feedback.user_id == current_user.id)
    if target_type:
        stmt = stmt.where(Feedback.target_type == target_type)
    if target_id:
        stmt = stmt.where(Feedback.target_id == target_id)
    stmt = stmt.order_by(Feedback.created_at.desc())
    return list((await db.execute(stmt)).scalars().all())
