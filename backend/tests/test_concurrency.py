"""Slow AI work can't take the whole server (core/concurrency.py, NFR-3, NFR-4)."""

import threading
import time
import uuid

import anyio
import anyio.to_thread
import pytest

from app.core import concurrency
from app.core.concurrency import AISlots, ai_route
from app.core.config import get_settings
from app.core.errors import AppError


def busy(slots: AISlots, key: str, started: threading.Event, release: threading.Event):
    """Hold one slot for `key` in another thread until `release` is set."""

    def run():
        with slots.hold(key):
            started.set()
            release.wait(5)

    t = threading.Thread(target=run)
    t.start()
    assert started.wait(5)
    return t


def test_one_person_can_run_only_a_few_ai_requests_at_once():
    slots = AISlots(total=10, per_key=1, wait_seconds=0.1)
    started, release = threading.Event(), threading.Event()
    t = busy(slots, "user:a", started, release)
    with pytest.raises(AppError) as e, slots.hold("user:a"):
        pass
    assert e.value.status == 429 and e.value.code == "busy_already"
    with slots.hold("user:b"):  # someone else is not held up
        pass
    release.set()
    t.join()
    with slots.hold("user:a"):  # free again once theirs finished
        pass


def test_when_every_slot_is_busy_a_new_request_hears_ai_busy_soon():
    slots = AISlots(total=1, per_key=5, wait_seconds=0.2)
    started, release = threading.Event(), threading.Event()
    t = busy(slots, "user:a", started, release)
    began = time.monotonic()
    with pytest.raises(AppError) as e, slots.hold("user:b"):
        pass
    assert e.value.status == 503 and e.value.code == "ai_unavailable"
    assert time.monotonic() - began < 2
    release.set()
    t.join()
    assert slots.running("user:b") == 0  # a refused request leaves nothing behind


def test_a_request_that_fails_gives_its_slot_back():
    slots = AISlots(total=1, per_key=1, wait_seconds=0.1)
    with pytest.raises(ValueError), slots.hold("user:a"):
        raise ValueError("the AI broke")
    assert slots.running("user:a") == 0
    with slots.hold("user:a"):
        pass


def test_a_wrapped_route_keeps_its_signature_and_finds_the_user(monkeypatch):
    monkeypatch.setattr(concurrency, "_slots", AISlots(total=5, per_key=1, wait_seconds=0.1))
    seen = []

    @ai_route()
    def route(thread_id: str, user_id: uuid.UUID = None):
        seen.append(concurrency.ai_slots().running(f"user:{user_id}"))
        return thread_id

    import inspect

    assert list(inspect.signature(route).parameters) == ["thread_id", "user_id"]
    user = uuid.uuid4()
    assert route("t1", user_id=user) == "t1"
    assert route("t2", user) == "t2"  # positional works too
    assert seen == [1, 1]


def test_the_shared_thread_pool_is_sized_from_settings(monkeypatch):
    monkeypatch.setattr(get_settings(), "api_threads", 77)

    async def check():
        before = anyio.to_thread.current_default_thread_limiter().total_tokens
        concurrency.size_thread_pool()
        return before, anyio.to_thread.current_default_thread_limiter().total_tokens

    before, after = anyio.run(check)
    assert before == 40 and after == 77


def test_the_database_pool_is_sized_from_settings():
    from app.core.db import get_engine

    pool = get_engine().pool
    cfg = get_settings()
    assert pool.size() == cfg.db_pool_size
    assert pool._max_overflow == cfg.db_max_overflow and pool._timeout == cfg.db_pool_timeout
