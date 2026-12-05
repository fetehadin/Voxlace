"""Voice input (FR-60): POST /transcribe."""

import uuid

from sqlalchemy import insert

from app.ai.client import AIUnavailable, Transcript
from app.core.db import user_session
from app.models import AICall
from tests.api.conftest import FakeAI

API = "/api/v1"
WEBM = ("voice.webm", b"\x1aE\xdf\xa3fake", "audio/webm;codecs=opus")


class ListeningAI(FakeAI):
    def __init__(self, busy=False):
        super().__init__()
        self.busy, self.heard = busy, []

    def transcribe(self, audio, mime, amharic, user_id=None):
        self.heard.append((audio, mime, amharic, user_id))
        if self.busy:
            raise AIUnavailable("all transcription models failed")
        return Transcript("Today I shipped the login page.", "groq", "whisper-large-v3-turbo")


def listen(api, busy=False):
    api.state["ai"] = ai = ListeningAI(busy)
    return ai


def test_a_recording_comes_back_as_words_to_edit(api):
    ai = listen(api)
    r = api.post(f"{API}/transcribe", files={"file": WEBM})
    assert r.status_code == 200, r.text
    assert r.json() == {"text": "Today I shipped the login page.", "note": None}
    audio, mime, amharic, user = ai.heard[0]
    assert (audio, mime, amharic, user) == (WEBM[1], "audio/webm", False, api.state["user"])


def test_amharic_in_profile_sends_it_the_amharic_way(api):
    ai = listen(api)
    assert api.put(f"{API}/profile", json={"language": "Amharic"}).status_code == 200
    api.post(f"{API}/transcribe", files={"file": WEBM})
    assert ai.heard[0][2] is True


def test_not_audio_is_refused(api):
    listen(api)
    r = api.post(f"{API}/transcribe", files={"file": ("a.txt", b"hello", "text/plain")})
    assert r.status_code == 400 and r.json()["error"]["code"] == "bad_audio"


def test_over_two_minutes_is_refused(api, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "transcribe_max_bytes", 10)
    ai = listen(api)
    r = api.post(f"{API}/transcribe", files={"file": ("v.webm", b"x" * 11, "audio/webm")})
    assert r.status_code == 413 and r.json()["error"]["code"] == "too_long"
    assert ai.heard == []


def test_thirty_a_day_then_type_instead(api):
    ai = listen(api)
    user = api.state["user"]
    with user_session(user) as s:
        s.execute(
            insert(AICall),
            [
                dict(
                    id=uuid.uuid4(),
                    user_id=user,
                    purpose="transcribe",
                    kind="transcribe",
                    ok=True,
                    attempts=1,
                    routes_tried=1,
                    latency_ms=1,
                )  # fmt: skip
                for _ in range(30)
            ],
        )
    r = api.post(f"{API}/transcribe", files={"file": WEBM})
    assert r.status_code == 429 and r.json()["error"]["code"] == "daily_limit"
    assert ai.heard == []


def test_another_users_voice_notes_dont_count(api, make_user):
    other = make_user()
    with user_session(other) as s:
        s.execute(
            insert(AICall),
            [
                dict(
                    id=uuid.uuid4(),
                    user_id=other,
                    purpose="transcribe",
                    kind="transcribe",
                    ok=True,
                    attempts=1,
                    routes_tried=1,
                    latency_ms=1,
                )  # fmt: skip
                for _ in range(30)
            ],
        )
    listen(api)
    assert api.post(f"{API}/transcribe", files={"file": WEBM}).status_code == 200


def test_busy_says_so(api):
    listen(api, busy=True)
    r = api.post(f"{API}/transcribe", files={"file": WEBM})
    assert r.status_code == 503 and r.json()["error"]["code"] == "ai_unavailable"
