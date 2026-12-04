import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class TopicsSummary(BaseModel):
    mastered: int = 0
    in_progress: int = 0
    total_documents: int = 0


class RecentChatItem(BaseModel):
    id: uuid.UUID
    title: str
    created_at: datetime
    message_count: int = 0


class WeeklyActivityPoint(BaseModel):
    date: str
    label: str
    messages: int
    minutes: int


class DashboardSummaryOut(BaseModel):
    learning_streak: int = 0
    topics_summary: TopicsSummary = Field(default_factory=TopicsSummary)
    recent_chats: list[RecentChatItem] = Field(default_factory=list)
    weekly_activity: list[WeeklyActivityPoint] = Field(default_factory=list)
    today_plan: list[dict[str, object]] = Field(default_factory=list)
    recommended_resources: list[dict[str, object]] = Field(default_factory=list)
