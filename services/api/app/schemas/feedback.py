import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

FeedbackTargetType = Literal["message", "recommendation", "product"]
FeedbackTag = Literal["incorrect", "too_hard", "too_easy", "not_relevant"]


class FeedbackCreate(BaseModel):
    target_type: FeedbackTargetType
    target_id: uuid.UUID | None = None
    rating: int = Field(ge=-1, le=5)
    tags: list[FeedbackTag] = Field(default_factory=list, max_length=4)
    comment: str | None = Field(default=None, max_length=2000)


class FeedbackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    target_type: str
    target_id: uuid.UUID | None
    rating: int
    tags: list[str]
    comment: str | None
    created_at: datetime
