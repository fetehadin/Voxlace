"""The contact form (POST /contact): one email to the support inbox through Resend's HTTP API,
with the visitor's address as Reply-To. Nothing is stored; the text is never logged.

Limits live in memory (one API process): 5 messages per visitor an hour, 200 a day in all, so
the form can't be used to flood the inbox or spend the Resend quota."""

import hashlib
import logging
import time
from collections import deque
from threading import Lock

import httpx

from app.core.config import get_settings
from app.core.errors import AppError

logger = logging.getLogger(__name__)

RESEND_URL = "https://api.resend.com/emails"
PER_VISITOR_HOUR = 5
PER_DAY = 200

_lock = Lock()
_recent: dict[str, deque[float]] = {}
_day: deque[float] = deque()


def _allow(visitor: str, now: float) -> None:
    key = hashlib.sha256(visitor.encode()).hexdigest()
    with _lock:
        while _day and now - _day[0] > 86400:
            _day.popleft()
        mine = _recent.setdefault(key, deque())
        while mine and now - mine[0] > 3600:
            mine.popleft()
        if len(mine) >= PER_VISITOR_HOUR or len(_day) >= PER_DAY:
            raise AppError(
                "contact_limit",
                "That's a lot of messages. Try again in an hour, or copy the address instead.",
                429,
            )
        mine.append(now)
        _day.append(now)


def send(*, email: str, message: str, name: str, visitor: str) -> None:
    settings = get_settings()
    if not settings.resend_api_key:
        raise AppError("contact_unavailable", "The contact form isn't set up yet.", 503)
    _allow(visitor, time.time())
    who = f"{name} <{email}>" if name else email
    try:
        r = httpx.post(
            RESEND_URL,
            headers={"Authorization": f"Bearer {settings.resend_api_key}"},
            json={
                "from": settings.contact_from,
                "to": [settings.contact_to],
                "reply_to": email,
                "subject": f"Voxlace contact from {name or email}",
                "text": f"From: {who}\n\n{message}",
            },
            timeout=15,
        )
    except httpx.HTTPError as e:
        logger.warning("contact: Resend unreachable (%s)", type(e).__name__)
        raise AppError("contact_unavailable", "Your message couldn't be sent.", 503) from e
    if r.status_code >= 300:
        # The status only: Resend's error text can echo the addresses.
        logger.warning("contact: Resend answered %s", r.status_code)
        raise AppError("contact_unavailable", "Your message couldn't be sent.", 503)
