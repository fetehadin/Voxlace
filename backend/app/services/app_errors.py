"""Unexpected server errors, for Admin → System (NFR-20, migration 0032).

Only what's needed to find the bug: request id, method, route template, status, the error's
type and the line of our code it came from. Never the error's message, the request, post
text, prompts or keys, since a message can quote any of them. Recording never raises: a
broken database must not turn one error into two.
"""

import logging
import traceback
from pathlib import Path

from sqlalchemy import text

import app
from app.core.db import get_engine

logger = logging.getLogger(__name__)


APP_DIR = Path(app.__file__).resolve().parent  # .../app, wherever the code is installed
# Frames that wrap every request: never where a bug is.
PLUMBING = ("app/core/request_id.py", "app/core/errors.py", "app/core/concurrency.py")


def _short(filename: str) -> str:
    """'app/services/drafting.py' for our code, the bare file name for anything else."""
    path = Path(filename).resolve()
    if path.is_relative_to(APP_DIR):
        return "app/" + path.relative_to(APP_DIR).as_posix()
    return path.name


def location(exc: BaseException) -> str:
    """'app/services/drafting.py:412 in compose_draft': the deepest frame in our own code
    (not the request plumbing), else the deepest frame anywhere."""
    frames = [(f, _short(f.filename)) for f in traceback.extract_tb(exc.__traceback__)]
    ours = [(f, p) for f, p in frames if p.startswith("app/") and p not in PLUMBING]
    picked = (ours or frames or [None])[-1]
    if picked is None:
        return "unknown"
    frame, path = picked
    return f"{path}:{frame.lineno} in {frame.name}"[:300]


def error_type(exc: BaseException) -> str:
    kind = type(exc)
    name = (
        kind.__qualname__
        if kind.__module__ == "builtins"
        else f"{kind.__module__}.{kind.__qualname__}"
    )
    return name[:120]


def record(request_id: str, method: str, route: str, status: int, exc: BaseException) -> None:
    try:
        with get_engine().begin() as conn:
            conn.execute(
                text(
                    "INSERT INTO app_errors (request_id, method, route, status, error_type, "
                    "location) VALUES (:r, :m, :p, :s, :t, :l)"
                ),
                {
                    "r": request_id[:32],
                    "m": method[:8],
                    "p": route[:200],
                    "s": status,
                    "t": error_type(exc),
                    "l": location(exc),
                },
            )
    except Exception:
        logger.exception("couldn't record a server error")
