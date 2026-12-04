from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel

from app.core.deps import get_current_user
from app.core.rate_limit import rate_limit_user
from app.models.user import User
from app.services.voice.agora import AgoraSessionOut, create_agora_voice_session
from app.services.voice.transcriber import get_voice_transcriber

router = APIRouter(prefix="/voice", tags=["voice"])

MAX_AUDIO_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_AUDIO_TYPES = {
    "audio/webm",
    "audio/ogg",
    "audio/wav",
    "audio/mpeg",
    "audio/mp4",
}


class TranscriptOut(BaseModel):
    text: str


@router.post(
    "/transcribe",
    response_model=TranscriptOut,
    dependencies=[Depends(rate_limit_user("voice", max_requests=15, window_seconds=60))],
)
async def transcribe_audio(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
) -> TranscriptOut:
    """Fallback audio transcription endpoint when browser Web Speech API is unavailable."""
    content_type = (file.content_type or "audio/webm").split(";")[0].strip().lower()
    if content_type not in ALLOWED_AUDIO_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported audio format '{content_type}'",
        )

    data = await file.read()
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Audio file is empty",
        )
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Audio file exceeds 5 MB limit",
        )

    transcriber = get_voice_transcriber()
    text = await transcriber.transcribe(data, content_type)
    return TranscriptOut(text=text)


@router.post(
    "/agora/session",
    response_model=AgoraSessionOut,
    dependencies=[Depends(rate_limit_user("agora", max_requests=15, window_seconds=60))],
)
async def start_agora_session(
    current_user: User = Depends(get_current_user),
) -> AgoraSessionOut:
    """Create an Agora RTC voice channel + token for live AI tutoring."""
    return create_agora_voice_session(current_user.id)
