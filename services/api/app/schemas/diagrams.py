import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class DiagramGenerateRequest(BaseModel):
    topic: str | None = Field(default=None, max_length=2000)
    message_id: uuid.UUID | None = None
    document_id: uuid.UUID | None = None


class DiagramOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    message_id: uuid.UUID | None
    type: str
    title: str
    source_text: str
    created_at: datetime
