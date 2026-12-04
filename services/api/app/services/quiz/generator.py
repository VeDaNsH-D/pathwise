import json
import uuid

from google.genai import types
from pydantic import BaseModel

from app.core.config import get_settings
from app.services.export.pdf import _clean_latex_math
from app.services.rag.gemini import _get_client, _safety_settings
from app.services.rag.retriever import RetrievedChunk


class _GeneratedQuestion(BaseModel):
    question: str
    options: list[str]
    correct_index: int
    hint: str
    explanation: str
    source_citation: str | None = None


class _QuizPayload(BaseModel):
    title: str
    questions: list[_GeneratedQuestion]


async def generate_quiz_questions(
    *,
    topic: str,
    difficulty: str,
    num_questions: int,
    chunks: list[RetrievedChunk],
) -> tuple[str, list[dict[str, object]]]:
    """Generate NotebookLM-style multiple-choice quiz questions with hints & explanations."""
    settings = get_settings()
    client = _get_client()

    sources_block = ""
    if chunks:
        formatted = "\n\n".join(
            f"[{c.filename}, p.{c.page_no}]\n{c.content}" for c in chunks
        )
        sources_block = (
            "\nUse the following student study material as the primary source and include "
            "`source_citation` (e.g. `filename, p.X`) on each question:\n"
            f"<sources>\n{formatted[:6000]}\n</sources>\n"
        )

    prompt = (
        f"Create a {difficulty}-difficulty interactive multiple-choice quiz with exactly "
        f"{num_questions} questions on the topic: '{topic}'.\n"
        "Requirements:\n"
        "- Each question must have exactly 4 distinct options.\n"
        "- `correct_index` must be 0, 1, 2, or 3.\n"
        "- Include a Socratic `hint` that guides thinking without giving away the answer.\n"
        "- Include a clear `explanation` of why the correct option is right.\n"
        "- Do NOT use LaTeX `$...$` delimiters; write math in plain text/Unicode.\n"
        f"{sources_block}"
    )

    response = await client.aio.models.generate_content(
        model=settings.GEMINI_CHAT_MODEL,
        contents=prompt,
        config=types.GenerateContentConfig(
            safety_settings=_safety_settings(),
            response_mime_type="application/json",
            response_schema=_QuizPayload,
            temperature=0.4,
        ),
    )

    data = json.loads(response.text or "{}")
    title = _clean_latex_math(str(data.get("title") or f"{topic} Quiz"))[:255]
    raw_questions = data.get("questions", [])[:num_questions]

    questions: list[dict[str, object]] = []
    for item in raw_questions:
        options = [
            _clean_latex_math(str(opt)) for opt in (item.get("options") or [])[:4]
        ]
        while len(options) < 4:
            options.append(f"Option {len(options) + 1}")
        correct_idx = int(item.get("correct_index", 0))
        if not 0 <= correct_idx <= 3:
            correct_idx = 0

        questions.append(
            {
                "id": str(uuid.uuid4()),
                "question": _clean_latex_math(str(item.get("question", ""))),
                "options": options,
                "correct_index": correct_idx,
                "hint": _clean_latex_math(str(item.get("hint", "Think about the core concept."))),
                "explanation": _clean_latex_math(str(item.get("explanation", ""))),
                "source_citation": (
                    str(item["source_citation"]) if item.get("source_citation") else None
                ),
            }
        )

    if not questions:
        raise ValueError("Failed to generate quiz questions")

    return title, questions
