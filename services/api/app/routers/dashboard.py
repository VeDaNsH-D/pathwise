import time
import uuid
from datetime import UTC, date, datetime, timedelta

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models.features import PlanItem, Resource
from app.models.rag import Conversation, Document, Message
from app.models.user import User
from app.schemas.dashboard import (
    DashboardSummaryOut,
    RecentChatItem,
    TopicsSummary,
    WeeklyActivityPoint,
)

router = APIRouter(prefix="/dashboard", tags=["dashboard"])

CACHE_TTL_SECONDS = 60.0
_summary_cache: dict[uuid.UUID, tuple[float, DashboardSummaryOut]] = {}


def clear_dashboard_cache(user_id: uuid.UUID | None = None) -> None:
    if user_id is None:
        _summary_cache.clear()
    else:
        _summary_cache.pop(user_id, None)


def _compute_streak(active_dates: set[date], today: date) -> int:
    if not active_dates:
        return 0
    cursor = today if today in active_dates else today - timedelta(days=1)
    streak = 0
    while cursor in active_dates:
        streak += 1
        cursor -= timedelta(days=1)
    return streak


@router.get("/summary", response_model=DashboardSummaryOut)
async def get_dashboard_summary(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> DashboardSummaryOut:
    """Return aggregated dashboard summary for the authenticated student (60s cache)."""
    now_mono = time.monotonic()
    cached = _summary_cache.get(current_user.id)
    if cached is not None and (now_mono - cached[0]) < CACHE_TTL_SECONDS:
        return cached[1]

    # Documents summary (filtered by user_id)
    docs = list(
        (
            await db.execute(
                select(Document).where(Document.user_id == current_user.id)
            )
        )
        .scalars()
        .all()
    )
    ready_docs = sum(1 for d in docs if d.status == "ready")
    subject_count = len(current_user.profile.subjects) if current_user.profile else 0

    # Recent conversations (filtered by user_id)
    conv_rows = (
        await db.execute(
            select(Conversation, func.count(Message.id))
            .outerjoin(Message, Message.conversation_id == Conversation.id)
            .where(Conversation.user_id == current_user.id)
            .group_by(Conversation.id)
            .order_by(Conversation.created_at.desc())
            .limit(5)
        )
    ).all()
    recent_chats = [
        RecentChatItem(
            id=conv.id,
            title=conv.title,
            created_at=conv.created_at,
            message_count=int(msg_count),
        )
        for conv, msg_count in conv_rows
    ]

    # Message activity for streak and 7-day chart (filtered by Conversation.user_id)
    today = datetime.now(UTC).date()
    week_start = datetime.now(UTC) - timedelta(days=30)
    msg_timestamps = list(
        (
            await db.execute(
                select(Message.created_at)
                .join(Conversation, Conversation.id == Message.conversation_id)
                .where(
                    Conversation.user_id == current_user.id,
                    Message.role == "user",
                    Message.created_at >= week_start,
                )
            )
        )
        .scalars()
        .all()
    )

    counts_by_day: dict[date, int] = {}
    for ts in msg_timestamps:
        day = ts.date()
        counts_by_day[day] = counts_by_day.get(day, 0) + 1

    active_dates = set(counts_by_day.keys()) | {d.created_at.date() for d in docs}
    streak = _compute_streak(active_dates, today)

    weekly_activity: list[WeeklyActivityPoint] = []
    for offset in range(6, -1, -1):
        day = today - timedelta(days=offset)
        msg_count = counts_by_day.get(day, 0)
        weekly_activity.append(
            WeeklyActivityPoint(
                date=day.isoformat(),
                label=day.strftime("%a"),
                messages=msg_count,
                minutes=msg_count * 5,
            )
        )

    today_end = datetime.combine(today + timedelta(days=1), datetime.min.time(), tzinfo=UTC)
    plan_rows = list(
        (
            await db.execute(
                select(PlanItem)
                .where(
                    PlanItem.user_id == current_user.id,
                    PlanItem.scheduled_at <= today_end,
                )
                .order_by(PlanItem.scheduled_at)
                .limit(5)
            )
        )
        .scalars()
        .all()
    )
    today_plan = [
        {
            "id": str(item.id),
            "topic": item.topic,
            "duration_minutes": item.duration_minutes,
            "status": item.status,
            "scheduled_at": item.scheduled_at.isoformat(),
        }
        for item in plan_rows
    ]

    resource_rows = list(
        (await db.execute(select(Resource).limit(4))).scalars().all()
    )
    recommended_resources = [
        {
            "id": str(r.id),
            "title": r.title,
            "provider": r.provider,
            "kind": r.kind,
            "url": r.url,
            "is_free": r.is_free,
        }
        for r in resource_rows
    ]

    summary = DashboardSummaryOut(
        learning_streak=streak,
        topics_summary=TopicsSummary(
            mastered=ready_docs,
            in_progress=max(subject_count - ready_docs, 0),
            total_documents=len(docs),
        ),
        recent_chats=recent_chats,
        weekly_activity=weekly_activity,
        today_plan=today_plan,
        recommended_resources=recommended_resources,
    )
    _summary_cache[current_user.id] = (now_mono, summary)
    return summary
