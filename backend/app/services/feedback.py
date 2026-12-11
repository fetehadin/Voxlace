"""Feedback (FR-64): a user tells the team about a bug, an idea, praise or anything else, and
sees the team's reply. Admins read and answer it through `services/admin.py` (FR-57).

A user may send 10 a day: enough for a bad day, not enough to flood the inbox.
"""

import uuid
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import text

from app.core.db import user_session
from app.core.errors import AppError

DAILY_LIMIT = 10
_COLUMNS = "id, kind, message, page, status, reply, replied_at, reply_seen_at, created_at"


def send(user_id: uuid.UUID, kind: str, message: str, page: str | None) -> dict[str, Any]:
    with user_session(user_id) as s:
        today = s.scalar(
            text("SELECT count(*) FROM feedback WHERE user_id = :u AND created_at > :since"),
            {"u": user_id, "since": datetime.now(UTC) - timedelta(days=1)},
        )
        if today >= DAILY_LIMIT:
            raise AppError(
                "too_much_feedback",
                "That's 10 messages today. Thank you! Write again tomorrow.",
                429,
            )
        row = s.execute(
            text(
                "INSERT INTO feedback (user_id, kind, message, page) "
                f"VALUES (:u, :k, :m, :p) RETURNING {_COLUMNS}"
            ),
            {"u": user_id, "k": kind, "m": message.strip(), "p": page},
        ).one()
        return dict(row._mapping)


def mine(user_id: uuid.UUID) -> list[dict[str, Any]]:
    with user_session(user_id) as s:
        rows = s.execute(
            text(
                f"SELECT {_COLUMNS} FROM feedback WHERE user_id = :u "
                "ORDER BY created_at DESC LIMIT 50"
            ),
            {"u": user_id},
        ).all()
        return [dict(r._mapping) for r in rows]


def mark_seen(user_id: uuid.UUID) -> None:
    with user_session(user_id) as s:
        s.execute(text("SELECT feedback_mark_seen()"))
