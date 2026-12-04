import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.db import get_db
from app.core.deps import get_current_user
from app.models.features import Plan, PlanItem
from app.models.user import User
from app.schemas.planner import (
    PlanGenerateRequest,
    PlanItemOut,
    PlanItemUpdateRequest,
    PlanOut,
)
from app.services.planner.scheduler import (
    break_goal_into_topics,
    build_ics_calendar,
    schedule_topics,
    sm2_next,
)

router = APIRouter(tags=["planner"])


@router.post("/plans/generate", response_model=PlanOut, status_code=status.HTTP_201_CREATED)
async def generate_plan(
    payload: PlanGenerateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Plan:
    """Break down a study goal and deterministically schedule sessions."""
    start = datetime.now(UTC).date()
    end = payload.exam_date if payload.exam_date and payload.exam_date >= start else (
        start + timedelta(days=7)
    )
    total_days = max(1, (end - start).days + 1)

    topics = await break_goal_into_topics(payload.goal, payload.weak_topics, total_days)
    slots = schedule_topics(
        topics,
        start_date=start,
        end_date=end,
        daily_hours=payload.daily_hours,
    )

    plan = Plan(
        user_id=current_user.id,
        goal=payload.goal.strip(),
        start_date=start,
        end_date=end,
    )
    db.add(plan)
    await db.flush()

    for topic, scheduled_at, duration in slots:
        db.add(
            PlanItem(
                plan_id=plan.id,
                user_id=current_user.id,
                topic=topic,
                scheduled_at=scheduled_at,
                duration_minutes=duration,
                status="pending",
            )
        )

    await db.commit()
    res = await db.execute(
        select(Plan).options(selectinload(Plan.items)).where(Plan.id == plan.id)
    )
    return res.scalar_one()


@router.get("/plans", response_model=list[PlanOut])
async def list_plans(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[Plan]:
    """List study plans belonging to the authenticated user."""
    res = await db.execute(
        select(Plan)
        .options(selectinload(Plan.items))
        .where(Plan.user_id == current_user.id)
        .order_by(Plan.created_at.desc())
    )
    return list(res.scalars().all())


@router.get("/plans/today", response_model=list[PlanItemOut])
async def get_today_plan_items(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[PlanItem]:
    """Return today's and upcoming pending/missed study sessions for the user."""
    today_end = datetime.combine(
        datetime.now(UTC).date() + timedelta(days=1),
        datetime.min.time(),
        tzinfo=UTC,
    )
    res = await db.execute(
        select(PlanItem)
        .where(
            PlanItem.user_id == current_user.id,
            PlanItem.scheduled_at <= today_end,
        )
        .order_by(PlanItem.scheduled_at)
    )
    return list(res.scalars().all())


@router.patch("/plan-items/{item_id}", response_model=PlanItemOut)
async def update_plan_item(
    item_id: uuid.UUID,
    payload: PlanItemUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> PlanItem:
    """Mark a study session completed (applying SM-2) or missed (auto-rescheduling)."""
    res = await db.execute(
        select(PlanItem).where(
            PlanItem.id == item_id,
            PlanItem.user_id == current_user.id,
        )
    )
    item = res.scalar_one_or_none()
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Plan item not found",
        )

    item.status = payload.status
    now = datetime.now(UTC)

    if payload.status == "completed":
        reps, ef, interval = sm2_next(
            repetitions=item.repetitions,
            ease_factor=item.ease_factor,
            interval_days=item.interval_days,
            quality=payload.quality,
        )
        item.repetitions = reps
        item.ease_factor = ef
        item.interval_days = interval
        item.next_review_at = now + timedelta(days=interval)

        # Schedule the spaced-repetition revision session automatically.
        db.add(
            PlanItem(
                plan_id=item.plan_id,
                user_id=current_user.id,
                topic=f"Revision: {item.topic}"[:255],
                scheduled_at=item.next_review_at,
                duration_minutes=max(20, item.duration_minutes // 2),
                status="pending",
                repetitions=reps,
                ease_factor=ef,
                interval_days=interval,
            )
        )
    elif payload.status == "missed":
        # Auto-reschedule missed session to tomorrow
        item.scheduled_at = now + timedelta(days=1)
        item.status = "pending"

    await db.commit()
    await db.refresh(item)
    return item


@router.get("/plans/{plan_id}/ics")
async def export_plan_ics(
    plan_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Response:
    """Export a study plan as an .ics file for Google Calendar."""
    res = await db.execute(
        select(Plan)
        .options(selectinload(Plan.items))
        .where(Plan.id == plan_id, Plan.user_id == current_user.id)
    )
    plan = res.scalar_one_or_none()
    if plan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Plan not found")

    ics_text = build_ics_calendar(plan, list(plan.items))
    return Response(
        content=ics_text,
        media_type="text/calendar",
        headers={"Content-Disposition": f'attachment; filename="pathwise-plan-{plan.id}.ics"'},
    )
