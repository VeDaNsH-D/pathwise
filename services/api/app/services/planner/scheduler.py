import json
from datetime import UTC, date, datetime, time, timedelta

from google.genai import types
from pydantic import BaseModel

from app.core.config import get_settings
from app.models.features import Plan, PlanItem
from app.services.rag.gemini import _get_client, _safety_settings


class _TopicSpec(BaseModel):
    topic: str
    duration_minutes: int


class _GoalBreakdown(BaseModel):
    topics: list[_TopicSpec]


def sm2_next(
    *,
    repetitions: int,
    ease_factor: float,
    interval_days: int,
    quality: int,
) -> tuple[int, float, int]:
    """Compute next (repetitions, ease_factor, interval_days) using SM-2."""
    q = max(0, min(5, quality))
    if q < 3:
        new_reps = 0
        new_interval = 1
    else:
        if repetitions == 0:
            new_interval = 1
        elif repetitions == 1:
            new_interval = 6
        else:
            new_interval = max(1, round(interval_days * ease_factor))
        new_reps = repetitions + 1

    new_ef = ease_factor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
    new_ef = max(1.3, round(new_ef, 2))
    return new_reps, new_ef, new_interval


async def break_goal_into_topics(
    goal: str,
    weak_topics: list[str],
    total_days: int,
) -> list[tuple[str, int]]:
    """Use Gemini structured output to break a study goal into ordered topics + minutes."""
    settings = get_settings()
    if settings.GEMINI_API_KEY and not settings.GEMINI_API_KEY.startswith("mock"):
        try:
            client = _get_client()
            weak_note = (
                f" Prioritize these weak topics: {', '.join(weak_topics)}."
                if weak_topics
                else ""
            )
            prompt = (
                f"Break this student study goal into 5 to 8 concrete study sessions "
                f"spread over {total_days} days.{weak_note}\n"
                f"Each session should be 30 to 90 minutes.\nGoal: {goal}"
            )
            resp = await client.aio.models.generate_content(
                model=settings.GEMINI_CHAT_MODEL,
                contents=prompt,
                config=types.GenerateContentConfig(
                    safety_settings=_safety_settings(),
                    response_mime_type="application/json",
                    response_schema=_GoalBreakdown,
                    temperature=0.3,
                ),
            )
            data = json.loads(resp.text or "{}")
            parsed = [
                (
                    str(item["topic"])[:255],
                    max(20, min(120, int(item.get("duration_minutes", 45)))),
                )
                for item in data.get("topics", [])
                if item.get("topic")
            ]
            if parsed:
                return parsed
        except Exception:
            pass

    # Deterministic fallback
    topics: list[tuple[str, int]] = []
    for wt in weak_topics:
        topics.append((f"Review: {wt.strip()}", 45))
    topics.extend(
        [
            (f"Foundations: {goal[:60]}", 45),
            (f"Core Concepts: {goal[:60]}", 60),
            (f"Practice Problems: {goal[:60]}", 45),
            (f"Mock Review & Self-Test: {goal[:60]}", 45),
        ]
    )
    return topics


def schedule_topics(
    topics: list[tuple[str, int]],
    *,
    start_date: date,
    end_date: date,
    daily_hours: float,
) -> list[tuple[str, datetime, int]]:
    """Deterministically pack topics into daily slots within daily_hours capacity."""
    daily_capacity = max(30, int(daily_hours * 60))
    total_days = max(1, (end_date - start_date).days + 1)

    scheduled: list[tuple[str, datetime, int]] = []
    day_offset = 0
    used_today = 0

    for topic, duration in topics:
        if used_today + duration > daily_capacity and used_today > 0:
            day_offset = (day_offset + 1) % total_days
            used_today = 0

        slot_day = start_date + timedelta(days=day_offset)
        slot_dt = datetime.combine(slot_day, time(9, 0), tzinfo=UTC) + timedelta(
            minutes=used_today
        )
        scheduled.append((topic, slot_dt, duration))
        used_today += duration

    return scheduled


def build_ics_calendar(plan: Plan, items: list[PlanItem]) -> str:
    """Render plan items as an RFC 5545 .ics calendar string."""
    lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//Pathwise//Study Planner//EN",
        f"X-WR-CALNAME:Pathwise - {plan.goal[:60]}",
    ]
    for item in items:
        start = item.scheduled_at.astimezone(UTC)
        end = start + timedelta(minutes=item.duration_minutes)
        lines.extend(
            [
                "BEGIN:VEVENT",
                f"UID:{item.id}@pathwise",
                f"DTSTAMP:{datetime.now(UTC).strftime('%Y%m%dT%H%M%SZ')}",
                f"DTSTART:{start.strftime('%Y%m%dT%H%M%SZ')}",
                f"DTEND:{end.strftime('%Y%m%dT%H%M%SZ')}",
                f"SUMMARY:{item.topic}",
                f"DESCRIPTION:Pathwise study session ({item.duration_minutes} min)",
                "END:VEVENT",
            ]
        )
    lines.append("END:VCALENDAR")
    return "\r\n".join(lines) + "\r\n"
