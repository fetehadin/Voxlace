"""Voice input (FR-60): Amharic goes to Gemini, everything else to Groq's Whisper, each with
the other as a backup. Free tiers on the app's keys only; no test calls a real API."""

from types import SimpleNamespace

import httpx
import pytest

from app.ai.client import BACKUP_NOTE, AIClient, AIUnavailable
from app.core.config import Settings
from tests.ai.test_client import api_error

AUDIO = b"\x1aE\xdf\xa3fake-webm"


class FakeGemini:
    def __init__(self, failures=()):
        self.failures = list(failures)
        self.calls = []

    def generate_content(self, model, contents, config):
        self.calls.append(SimpleNamespace(model=model, contents=contents, config=config))
        if self.failures:
            raise api_error(self.failures.pop(0))
        return SimpleNamespace(text=" ዛሬ አዲስ ገጽ ሰራሁ \n", model_version=f"{model}-001")


class FakeWhisper:
    def __init__(self, statuses=()):
        self.statuses = list(statuses)
        self.requests: list[httpx.Request] = []

    def __call__(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        if self.statuses:
            code = self.statuses.pop(0)
            return httpx.Response(code, json={"error": {"message": f"fake {code}"}})
        return httpx.Response(200, json={"text": " Today I shipped the login page. "})


def make(gemini=None, whisper=None, groq_key="g"):
    records = []
    settings = Settings(_env_file=None, gemini_api_key="test", groq_api_key=groq_key)
    client = AIClient(
        settings,
        genai_client=SimpleNamespace(models=gemini or FakeGemini()),
        sleep=lambda _: None,
        http=httpx.Client(transport=httpx.MockTransport(whisper or FakeWhisper())),
        recorder=records.append,
    )
    return client, records


def test_english_goes_to_whisper_word_for_word():
    whisper = FakeWhisper()
    client, records = make(whisper=whisper)
    t = client.transcribe(AUDIO, "audio/webm", amharic=False)
    assert (t.text, t.provider, t.model, t.note) == (
        "Today I shipped the login page.", "groq", "whisper-large-v3-turbo", None,
    )  # fmt: skip
    sent = whisper.requests[0]
    assert sent.url.path.endswith("/audio/transcriptions")
    assert b'name="model"\r\n\r\nwhisper-large-v3-turbo' in sent.content
    assert b'name="temperature"\r\n\r\n0' in sent.content
    assert AUDIO in sent.content
    assert records[0].purpose == "transcribe" and records[0].ok


def test_amharic_goes_to_gemini_with_a_verbatim_prompt():
    gemini = FakeGemini()
    client, _ = make(gemini=gemini)
    t = client.transcribe(AUDIO, "audio/webm", amharic=True)
    assert (t.text, t.provider, t.model, t.note) == (
        "ዛሬ አዲስ ገጽ ሰራሁ", "google", "gemini-flash-lite-latest", None,
    )  # fmt: skip
    prompt, part = gemini.calls[0].contents
    assert "exactly what was said" in prompt and "translate" in prompt
    assert part.inline_data.data == AUDIO and part.inline_data.mime_type == "audio/webm"
    assert gemini.calls[0].config.temperature == 0


def test_busy_gemini_falls_back_to_whisper_and_says_check_the_amharic():
    whisper = FakeWhisper()
    client, _ = make(gemini=FakeGemini(failures=[429, 429, 429]), whisper=whisper)
    t = client.transcribe(AUDIO, "audio/webm", amharic=True)
    assert t.provider == "groq" and t.note == BACKUP_NOTE
    assert b'name="language"\r\n\r\nam' in whisper.requests[0].content


def test_busy_whisper_falls_back_to_gemini_quietly():
    client, _ = make(whisper=FakeWhisper(statuses=[429, 429, 429]))
    t = client.transcribe(AUDIO, "audio/webm", amharic=False)
    assert t.provider == "google" and t.note is None


def test_both_down_is_unavailable_and_recorded():
    client, records = make(
        gemini=FakeGemini(failures=[500] * 9), whisper=FakeWhisper(statuses=[500] * 9)
    )
    with pytest.raises(AIUnavailable):
        client.transcribe(AUDIO, "audio/webm", amharic=False)
    assert records[-1].purpose == "transcribe" and not records[-1].ok


def test_only_one_model_for_the_amharic_test():
    gemini, whisper = FakeGemini(failures=[500] * 9), FakeWhisper()
    client, _ = make(gemini=gemini, whisper=whisper)
    with pytest.raises(AIUnavailable):
        client.transcribe(AUDIO, "audio/webm", amharic=True, only="google")
    assert whisper.requests == []
