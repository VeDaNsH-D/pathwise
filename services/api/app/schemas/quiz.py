import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field

QuizDifficulty = Literal["easy", "medium", "hard"]


class QuizGenerateRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=300)
    document_id: uuid.UUID | None = None
    difficulty: QuizDifficulty = "medium"
    num_questions: int = Field(default=5, ge=3, le=10)


class QuizQuestionOut(BaseModel):
    id: str
    question: str
    options: list[str]
    correct_index: int
    hint: str
    explanation: str
    source_citation: str | None = None


class QuizOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    topic: str
    difficulty: str
    questions: list[QuizQuestionOut]
    score: int | None
    total_questions: int
    created_at: datetime


class QuizSubmitRequest(BaseModel):
    answers: dict[str, int] = Field(default_factory=dict)


class QuizSubmitResult(BaseModel):
    quiz_id: uuid.UUID
    score: int
    total_questions: int
    percentage: int
    results: list[dict[str, object]]
