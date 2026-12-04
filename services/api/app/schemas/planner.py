import uuid
from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field


class PlanGenerateRequest(BaseModel):
    goal: str = Field(min_length=2, max_length=1000)
    exam_date: date | None = None
    daily_hours: float = Field(default=2.0, gt=0, le=16)
    weak_topics: list[str] = Field(default_factory=list, max_length=20)


class PlanItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    plan_id: uuid.UUID
    topic: str
    scheduled_at: datetime
    duration_minutes: int
    status: str
    repetitions: int
    ease_factor: float
    interval_days: int
    next_review_at: datetime | None


class PlanOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    goal: str
    start_date: date
    end_date: date
    created_at: datetime
    items: list[PlanItemOut] = Field(default_factory=list)


class PlanItemUpdateRequest(BaseModel):
    status: Literal["pending", "completed", "missed"]
    quality: int = Field(default=4, ge=0, le=5)
