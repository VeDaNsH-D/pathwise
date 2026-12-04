from typing import Protocol

from google.genai import types

from app.core.config import get_settings
from app.services.rag.gemini import _get_client, _safety_settings


class VoiceTranscriber(Protocol):
    async def transcribe(self, audio_bytes: bytes, mime_type: str) -> str: ...


class GeminiVoiceTranscriber:
    """Fallback speech-to-text provider using Gemini multimodal audio input."""

    async def transcribe(self, audio_bytes: bytes, mime_type: str) -> str:
        settings = get_settings()
        client = _get_client()
        response = await client.aio.models.generate_content(
            model=settings.GEMINI_LITE_MODEL,
            contents=[
                types.Part.from_bytes(data=audio_bytes, mime_type=mime_type),
                "Transcribe this student's spoken question accurately. "
                "Return only the plain transcript text with no extra commentary.",
            ],
            config=types.GenerateContentConfig(
                safety_settings=_safety_settings(),
                temperature=0.0,
            ),
        )
        return (response.text or "").strip()


def get_voice_transcriber() -> VoiceTranscriber:
    return GeminiVoiceTranscriber()
