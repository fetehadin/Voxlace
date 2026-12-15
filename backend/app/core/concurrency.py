"""Keeps slow AI work from taking the whole server (NFR-3, NFR-4).

Almost every route is a plain `def`, so FastAPI runs it on one shared pool of threads. A draft
holds its thread for 10–40 s while the AI writes. Without a limit, enough drafts at once would
take every thread, and even opening a page would wait behind them. So:

- the shared pool is sized in settings (`api_threads`), set when the app starts;
- AI routes share a smaller number of slots (`ai_max_concurrent`). When all are busy, a new AI
  request waits a few seconds for one, then gets the usual "AI is busy" answer, with the
  user's input kept. The other threads stay free for everything else;
- one person (or one guest address) may run only a few AI requests at once (`ai_per_user`),
  so a single account can't fill the slots for everyone.
"""

import functools
import inspect
import threading
from collections import Counter
from collections.abc import Callable, Iterator
from contextlib import contextmanager

import anyio.to_thread

from app.core.config import get_settings
from app.core.errors import AppError

AI_BUSY = "The AI service is busy right now. Try again in a minute."
ALREADY_WRITING = (
    "You already have a few requests being written. Wait for one to finish, then try again."
)


class AISlots:
    def __init__(self, total: int, per_key: int, wait_seconds: float) -> None:
        self.total, self.per_key, self.wait = total, per_key, wait_seconds
        self._slots = threading.BoundedSemaphore(total)
        self._lock = threading.Lock()
        self._running: Counter[str] = Counter()

    def running(self, key: str) -> int:
        with self._lock:
            return self._running[key]

    @contextmanager
    def hold(self, key: str) -> Iterator[None]:
        """One AI request for `key` (a user id or a guest's address). Raises AppError 429
        when they already have `per_key` running, 503 when no slot frees up in time."""
        with self._lock:
            if self._running[key] >= self.per_key:
                raise AppError("busy_already", ALREADY_WRITING, 429)
            self._running[key] += 1
        try:
            if not self._slots.acquire(timeout=self.wait):
                raise AppError("ai_unavailable", AI_BUSY, 503)
            try:
                yield
            finally:
                self._slots.release()
        finally:
            with self._lock:
                self._running[key] -= 1
                if self._running[key] <= 0:
                    del self._running[key]


_slots: AISlots | None = None
_slots_lock = threading.Lock()


def ai_slots() -> AISlots:
    global _slots
    with _slots_lock:
        if _slots is None:
            cfg = get_settings()
            _slots = AISlots(cfg.ai_max_concurrent, cfg.ai_per_user, cfg.ai_slot_wait_seconds)
        return _slots


def reset_ai_slots() -> None:
    """Forget the slots so the next request reads the settings again (tests)."""
    global _slots
    with _slots_lock:
        _slots = None


def ai_route(key: Callable[[dict], str] | None = None):
    """Wrap a sync AI route: it runs only while holding an AI slot. `key` picks whose request
    it is from the route's arguments; by default the signed-in `user_id`. The route keeps
    its signature, so FastAPI still sees its parameters."""

    def decorate(route):
        signature = inspect.signature(route)

        @functools.wraps(route)
        def wrapper(*args, **kwargs):
            given = signature.bind_partial(*args, **kwargs).arguments
            who = key(given) if key else f"user:{given['user_id']}"
            with ai_slots().hold(who):
                return route(*args, **kwargs)

        return wrapper

    return decorate


def size_thread_pool() -> None:
    """The shared pool every plain `def` route runs on (anyio's default is 40)."""
    anyio.to_thread.current_default_thread_limiter().total_tokens = get_settings().api_threads
