"""Voice input (FR-60): speak instead of typing. The words go into the box for the user to
check and edit; nothing is sent or drafted until they press the button.

The audio is passed to the model and dropped when the request ends: never written to disk or
the database. Logged-in users only, at most 30 a day (counted in `ai_calls`), up to 2 minutes
(the browser stops recording at 2:00; the server refuses anything over the size cap).
"""

import uuid
from datetime import UTC, datetime, time

from sqlalchemy import func, select

from app.ai.client import AIClient, AIUnavailable, Transcript
from app.core.config import get_settings
from app.core.db import user_session
from app.models import AICall, SourcePost
from app.services.profile import get_profile
from app.services.voice import ETHIOPIC

# What browsers record (Chrome/Firefox: webm or ogg with Opus; Safari: mp4/m4a).
AUDIO_TYPES = {"audio/webm", "audio/ogg", "audio/mp4", "audio/mpeg", "audio/wav", "audio/x-m4a",
               "audio/m4a", "audio/aac"}  # fmt: skip
AMHARIC_SHARE = 0.5  # "Same as my posts": half their recent posts in Ethiopic script


class TranscribeError(Exception):
    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


def speaks_amharic(user_id: uuid.UUID) -> bool:
    """Profile → "Write drafts in": Amharic, or "Same as my posts" when most recent posts are."""
    language = get_profile(user_id).language
    if language != "auto":
        return language == "Amharic"
    with user_session(user_id) as s:
        texts = s.scalars(
            select(SourcePost.text)
            .where(SourcePost.user_id == user_id)
            .order_by(SourcePost.posted_at.desc().nulls_last())
            .limit(50)
        ).all()
    return (
        bool(texts) and sum(bool(ETHIOPIC.search(t)) for t in texts) / len(texts) >= AMHARIC_SHARE
    )


def used_today(user_id: uuid.UUID) -> int:
    start = datetime.combine(datetime.now(UTC).date(), time(), tzinfo=UTC)
    with user_session(user_id) as s:
        return s.scalar(
            select(func.count())
            .select_from(AICall)
            .where(
                AICall.user_id == user_id,
                AICall.purpose == "transcribe",
                AICall.ok,
                AICall.created_at >= start,
            )  # fmt: skip
        )


def transcribe(user_id: uuid.UUID, audio: bytes, mime: str, ai: AIClient) -> Transcript:
    cfg = get_settings()
    mime = (mime or "").split(";")[0].strip().lower()
    if mime not in AUDIO_TYPES:
        raise TranscribeError("bad_audio", "That recording couldn't be read. Try again.")
    if not audio:
        raise TranscribeError("empty_audio", "Nothing was recorded. Try again.")
    if len(audio) > cfg.transcribe_max_bytes:
        raise TranscribeError("too_long", "Recordings can be up to 2 minutes.", 413)
    if used_today(user_id) >= cfg.transcribe_daily_limit:
        raise TranscribeError(
            "daily_limit",
            f"You've used today's {cfg.transcribe_daily_limit} voice notes. "
            "Type instead; the count resets at midnight UTC.",
            429,
        )
    try:
        return ai.transcribe(audio, mime, amharic=speaks_amharic(user_id), user_id=user_id)
    except AIUnavailable as e:
        raise TranscribeError(
            "ai_unavailable", "Voice input is busy right now. Try again in a minute, or type.", 503
        ) from e
