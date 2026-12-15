"""Through the real app: AI routes are limited per person (core/concurrency.py, NFR-3)."""

import threading

from app.core import concurrency
from app.core.concurrency import AISlots
from tests.test_concurrency import busy


def test_ai_routes_answer_busy_already_through_the_api(api, monkeypatch):
    """Through the real app: with their slots full, the draft route says so in the usual
    error shape, and nothing reaches the AI."""
    monkeypatch.setattr(concurrency, "_slots", AISlots(total=5, per_key=1, wait_seconds=0.1))
    user = api.state["user"]
    started, release = threading.Event(), threading.Event()
    t = busy(concurrency.ai_slots(), f"user:{user}", started, release)
    try:
        r = api.post("/api/v1/drafts/generate", json={"platform": "x", "topic": "Shipped it"})
    finally:
        release.set()
        t.join()
    assert r.status_code == 429 and r.json()["error"]["code"] == "busy_already"
