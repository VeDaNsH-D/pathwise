import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict

InteractionAction = Literal["view", "click", "save", "like", "dislike"]


class ResourceOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    kind: str
    title: str
    url: str
    provider: str
    is_free: bool
    price: float | None
    level: str
    duration_minutes: int
    language: str
    description: str | None
    score: float = 0.0
    why_this: str = ""
    user_action: str | None = None


class InteractionCreate(BaseModel):
    resource_id: uuid.UUID
    action: InteractionAction


class InteractionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    resource_id: uuid.UUID
    action: str
    created_at: datetime
