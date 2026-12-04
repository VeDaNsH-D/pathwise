from collections.abc import AsyncGenerator

from google import genai
from google.genai import types

from app.core.config import get_settings


def _get_client() -> genai.Client:
    settings = get_settings()
    if not settings.GEMINI_API_KEY:
        raise RuntimeError("GEMINI_API_KEY is not configured")
    return genai.Client(api_key=settings.GEMINI_API_KEY)


def _safety_settings() -> list[types.SafetySetting]:
    """Age-appropriate safety settings for student-facing responses."""
    return [
        types.SafetySetting(
            category=types.HarmCategory.HARM_CATEGORY_HARASSMENT,
            threshold=types.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
        ),
        types.SafetySetting(
            category=types.HarmCategory.HARM_CATEGORY_HATE_SPEECH,
            threshold=types.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
        ),
        types.SafetySetting(
            category=types.HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
            threshold=types.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
        ),
        types.SafetySetting(
            category=types.HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
            threshold=types.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
        ),
    ]


async def embed_texts(
    texts: list[str],
    task_type: str = "RETRIEVAL_DOCUMENT",
) -> list[list[float]]:
    """Generate 768-dimensional embeddings using the configured Gemini embedding model."""
    if not texts:
        return []

    settings = get_settings()
    client = _get_client()
    embeddings: list[list[float]] = []

    batch_size = 50
    for i in range(0, len(texts), batch_size):
        batch = texts[i : i + batch_size]
        response = await client.aio.models.embed_content(
            model=settings.GEMINI_EMBED_MODEL,
            contents=batch,
            config=types.EmbedContentConfig(
                task_type=task_type,
                output_dimensionality=settings.GEMINI_EMBED_DIMENSIONS,
            ),
        )
        for emb in response.embeddings or []:
            values = list(emb.values or [])
            embeddings.append(values[: settings.GEMINI_EMBED_DIMENSIONS])

    return embeddings


async def embed_query(text: str) -> list[float]:
    """Generate a 768-dimensional query embedding."""
    vectors = await embed_texts([text], task_type="RETRIEVAL_QUERY")
    return vectors[0]


async def stream_tutor_response(
    *,
    system_instruction: str,
    contents: list[types.Content],
) -> AsyncGenerator[str, None]:
    """Stream tutor response tokens from the configured Gemini chat model."""
    settings = get_settings()
    client = _get_client()

    config = types.GenerateContentConfig(
        system_instruction=system_instruction,
        safety_settings=_safety_settings(),
        temperature=0.4,
    )

    stream = await client.aio.models.generate_content_stream(
        model=settings.GEMINI_CHAT_MODEL,
        contents=contents,
        config=config,
    )
    async for chunk in stream:
        if chunk.text:
            yield chunk.text


async def summarize_history(history_text: str) -> str:
    """Summarize older conversation turns using the lightweight Gemini model."""
    settings = get_settings()
    client = _get_client()

    response = await client.aio.models.generate_content(
        model=settings.GEMINI_LITE_MODEL,
        contents=(
            "Summarize the following student-tutor conversation concisely in 3-5 bullet points, "
            "preserving key topics covered, misconceptions, and unresolved questions:\n\n"
            f"{history_text}"
        ),
        config=types.GenerateContentConfig(
            safety_settings=_safety_settings(),
            temperature=0.2,
            max_output_tokens=300,
        ),
    )
    return (response.text or "").strip()
