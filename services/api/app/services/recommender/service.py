import re
import uuid
from datetime import UTC, datetime, timedelta

import httpx
from google.genai import types
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.models.features import Interaction, Resource
from app.models.user import User
from app.schemas.recommendations import ResourceOut
from app.services.rag.gemini import _get_client, _safety_settings
from app.services.recommender.catalog import CURATED_COURSES

YOUTUBE_SEARCH_URL = "https://www.googleapis.com/youtube/v3/search"
YOUTUBE_CACHE_TTL_DAYS = 3


async def ensure_curated_catalog(db: AsyncSession) -> None:
    """Seed curated free/paid courses into resources if none exist yet."""
    existing = await db.execute(select(Resource.id).where(Resource.kind == "course").limit(1))
    if existing.scalar_one_or_none() is not None:
        return

    for item in CURATED_COURSES:
        db.add(Resource(**item))
    await db.commit()


async def fetch_youtube_if_needed(db: AsyncSession, topic: str) -> None:
    """Fetch YouTube results only on explicit search when key is set and cache is stale."""
    settings = get_settings()
    clean_topic = topic.strip()
    if not clean_topic or not settings.YOUTUBE_API_KEY:
        return

    cutoff = datetime.now(UTC) - timedelta(days=YOUTUBE_CACHE_TTL_DAYS)
    cached = await db.execute(
        select(Resource.id)
        .where(
            Resource.kind == "youtube",
            Resource.fetched_at >= cutoff,
            Resource.title.ilike(f"%{clean_topic}%"),
        )
        .limit(1)
    )
    if cached.scalar_one_or_none() is not None:
        return

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                YOUTUBE_SEARCH_URL,
                params={
                    "part": "snippet",
                    "q": f"{clean_topic} tutorial lecture",
                    "type": "video",
                    "maxResults": 5,
                    "key": settings.YOUTUBE_API_KEY,
                },
            )
            if resp.status_code != 200:
                return
            items = resp.json().get("items", [])
    except Exception:
        return

    for entry in items:
        video_id = entry.get("id", {}).get("videoId")
        snippet = entry.get("snippet", {})
        if not video_id:
            continue
        url = f"https://www.youtube.com/watch?v={video_id}"
        exists = await db.execute(select(Resource.id).where(Resource.url == url))
        if exists.scalar_one_or_none() is not None:
            continue
        db.add(
            Resource(
                kind="youtube",
                title=str(snippet.get("title", clean_topic))[:255],
                url=url,
                provider=str(snippet.get("channelTitle", "YouTube"))[:100],
                is_free=True,
                price=None,
                level="Beginner",
                duration_minutes=20,
                language="en",
                description=str(snippet.get("description", ""))[:500],
            )
        )
    await db.commit()


async def _generate_why_this(topic: str, user_level: str, resources: list[ResourceOut]) -> None:
    """Populate concise one-line why_this explanations using Gemini Flash-Lite."""
    if not resources:
        return
    settings = get_settings()
    if not settings.GEMINI_API_KEY or settings.GEMINI_API_KEY.startswith("mock"):
        for r in resources:
            r.why_this = f"Matches your {user_level} level and interest in {topic}."
        return

    try:
        client = _get_client()
        items_text = "\n".join(
            f"{idx}. {r.title} ({r.provider}, {r.level})" for idx, r in enumerate(resources)
        )
        resp = await client.aio.models.generate_content(
            model=settings.GEMINI_LITE_MODEL,
            contents=(
                f"For a {user_level} student studying '{topic}', write a 1-sentence reason "
                "(max 15 words each) for each numbered resource. Return one line per index "
                "formatted as `0: reason`:\n"
                f"{items_text}"
            ),
            config=types.GenerateContentConfig(
                safety_settings=_safety_settings(),
                temperature=0.3,
                max_output_tokens=300,
            ),
        )
        lines = (resp.text or "").splitlines()
        for line in lines:
            match = re.match(r"^\s*(\d+)\s*:\s*(.+)$", line)
            if match:
                idx = int(match.group(1))
                if 0 <= idx < len(resources):
                    resources[idx].why_this = match.group(2).strip()
    except Exception:
        pass

    for r in resources:
        if not r.why_this:
            r.why_this = f"Recommended {r.kind} from {r.provider} for {topic}."


async def get_recommendations(
    db: AsyncSession,
    *,
    user: User,
    topic: str = "",
    free_filter: str = "all",
    level: str | None = None,
    max_duration: int | None = None,
    language: str | None = None,
    limit: int = 10,
) -> list[ResourceOut]:
    """Retrieve, filter, and rank YouTube + course resources for the student."""
    await ensure_curated_catalog(db)

    effective_topic = topic.strip()
    if effective_topic:
        await fetch_youtube_if_needed(db, effective_topic)
    elif user.profile and user.profile.subjects:
        effective_topic = " ".join(user.profile.subjects)

    stmt = select(Resource)
    if free_filter == "free":
        stmt = stmt.where(Resource.is_free.is_(True))
    elif free_filter == "paid":
        stmt = stmt.where(Resource.is_free.is_(False))
    if level:
        stmt = stmt.where(Resource.level.ilike(f"%{level.strip()}%"))
    if max_duration is not None:
        stmt = stmt.where(Resource.duration_minutes <= max_duration)
    if language:
        stmt = stmt.where(Resource.language == language.strip().lower())

    candidates = list((await db.execute(stmt)).scalars().all())
    if not candidates:
        return []

    # Load user's past interactions (filtered by user_id)
    interactions = list(
        (
            await db.execute(
                select(Interaction).where(Interaction.user_id == user.id)
            )
        )
        .scalars()
        .all()
    )
    action_by_resource: dict[uuid.UUID, str] = {}
    for inter in interactions:
        action_by_resource[inter.resource_id] = inter.action

    query_terms = {t for t in re.findall(r"\w+", effective_topic.lower()) if len(t) > 2}
    user_level = (user.profile.level if user.profile and user.profile.level else "Beginner")
    preferred_format = (
        user.profile.preferred_format if user.profile else None
    )

    scored: list[ResourceOut] = []
    for res in candidates:
        haystack = f"{res.title} {res.description or ''} {res.provider}".lower()
        term_hits = sum(1 for t in query_terms if t in haystack)
        score = term_hits * 2.0

        if user_level.lower() in res.level.lower():
            score += 1.5
        if preferred_format == "video" and res.kind == "youtube":
            score += 1.0
        if res.is_free:
            score += 0.3

        action = action_by_resource.get(res.id)
        if action in ("like", "save"):
            score += 2.0
        elif action == "dislike":
            score -= 5.0

        scored.append(
            ResourceOut(
                id=res.id,
                kind=res.kind,
                title=res.title,
                url=res.url,
                provider=res.provider,
                is_free=res.is_free,
                price=res.price,
                level=res.level,
                duration_minutes=res.duration_minutes,
                language=res.language,
                description=res.description,
                score=round(score, 2),
                user_action=action,
            )
        )

    scored.sort(key=lambda r: r.score, reverse=True)
    top_results = scored[:limit]
    await _generate_why_this(effective_topic or "your studies", user_level, top_results)
    return top_results
