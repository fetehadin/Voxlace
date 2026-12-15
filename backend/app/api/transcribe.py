"""Voice input (FR-60): POST an audio recording, get the words back to edit."""

import uuid

from fastapi import APIRouter, Depends, File, UploadFile

from app.ai.client import AIClient
from app.api.deps import get_ai
from app.core.auth import current_user
from app.core.concurrency import ai_route
from app.core.config import get_settings
from app.core.errors import AppError
from app.schemas import TranscriptOut
from app.services import transcription

router = APIRouter(tags=["voice input"])


@router.post("/transcribe", response_model=TranscriptOut)
@ai_route()
def transcribe(
    file: UploadFile = File(...),
    user_id: uuid.UUID = Depends(current_user),
    ai: AIClient = Depends(get_ai),
) -> TranscriptOut:
    """The audio is read in memory, passed on and dropped: never saved."""
    audio = file.file.read(get_settings().transcribe_max_bytes + 1)
    try:
        t = transcription.transcribe(user_id, audio, file.content_type or "", ai)
    except transcription.TranscribeError as e:
        raise AppError(e.code, e.message, e.status) from e
    return TranscriptOut(text=t.text, note=t.note)
