"""The admin panel (FR-57): roles, the overview numbers, the audit log, active days.

Every read and change goes through a SECURITY DEFINER database function (migration 0027) that
first checks the caller is an admin, so a missed check here still can't leak anything: the
database answers SQLSTATE 42501 and we turn that into a 404. Numbers only, never post text.
"""

import time
import uuid
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Any

from psycopg.errors import InsufficientPrivilege, NoDataFound
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.db import user_session
from app.core.errors import AppError

ROLES = ("admin", "super")


def not_admin() -> AppError:
    # 404, not 403: the admin area doesn't exist for anyone else (backend CLAUDE.md).
    return AppError("not_found", "That page doesn't exist.", 404)


def role_of(user_id: uuid.UUID) -> str | None:
    """'admin', 'super' or None. Safe for anyone to ask about themselves."""
    with user_session(user_id) as s:
        return s.scalar(text("SELECT my_admin_role()"))


def _call(user_id: uuid.UUID, sql: str, params: dict[str, Any] | None = None):
    try:
        with user_session(user_id) as s:
            return s.execute(text(sql), params or {}).all()
    except DBAPIError as e:
        # "admins only": not an admin at all, so the page doesn't exist. "super admins only" is
        # an admin without the right, which _act explains.
        if isinstance(e.orig, InsufficientPrivilege) and _message(e) == "admins only":
            raise not_admin() from e
        raise


def _message(e: DBAPIError) -> str:
    diag = getattr(e.orig, "diag", None)
    return (diag.message_primary if diag else None) or ""


def overview(user_id: uuid.UUID) -> dict[str, Any]:
    return _call(user_id, "SELECT admin_overview()")[0][0]


def audit_log(
    user_id: uuid.UUID, limit: int = 100, before: int | None = None, target: uuid.UUID | None = None
) -> list[dict[str, Any]]:
    rows = _call(
        user_id,
        "SELECT * FROM admin_audit_log(:limit, :before, :target)",
        {"limit": limit, "before": before, "target": target},
    )
    return [dict(r._mapping) for r in rows]


@dataclass(frozen=True)
class DbCheck:
    ms: int


def ping_database(user_id: uuid.UUID) -> DbCheck:
    """How long the overview numbers take right now: the heaviest admin query."""
    start = time.perf_counter()
    overview(user_id)
    return DbCheck(round((time.perf_counter() - start) * 1000))


def record_visit(user_id: uuid.UUID) -> None:
    """One more visit today (UTC) for this user; capped at 500 a day."""
    with user_session(user_id) as s:
        s.execute(
            text(
                "INSERT INTO usage_daily AS u (user_id, day) "
                "VALUES (:uid, (now() AT TIME ZONE 'UTC')::date) "
                "ON CONFLICT (user_id, day) DO UPDATE SET visits = least(u.visits + 1, 500)"
            ),
            {"uid": user_id},
        )


def system_checks(user_id: uuid.UUID) -> list[tuple[str, list[dict[str, Any]]]]:
    """How this server is set up. Says only whether a secret is set, never what it is."""
    from app.core.config import get_settings

    cfg = get_settings()
    db = ping_database(user_id)
    chain = ", ".join(f"{p}:{m}" for p, m in cfg.generation_chain) or "none"
    light = ", ".join(f"{p}:{m}" for p, m in cfg.chain_for("proofread")) or "none"

    def secret(label: str, value: str, name: str, needed: bool = True) -> dict[str, Any]:
        is_set = bool(value.strip())
        ok = is_set if needed else (True if is_set else None)
        return {"label": label, "ok": ok, "value": "Set" if is_set else "Not set", "hint": name}

    def info(label: str, value: str, hint: str | None = None) -> dict[str, Any]:
        return {"label": label, "ok": None, "value": value, "hint": hint}

    return [
        (
            "App",
            [
                info("Environment", cfg.app_env, "APP_ENV"),
                {
                    "label": "Database answered in",
                    "ok": db.ms < 1500,
                    "value": f"{db.ms} ms",
                    "hint": "The overview numbers, fetched just now.",
                },
                info("Site address", cfg.frontend_url, "FRONTEND_URL"),
            ],
        ),
        (
            "Sign-in and access",
            [
                {
                    "label": "Login (Supabase)",
                    "ok": cfg.login_configured,
                    "value": "On" if cfg.login_configured else "Off: everyone is the dev user",
                    "hint": "SUPABASE_URL or SUPABASE_JWT_SECRET",
                },
                info(
                    "Who can sign up",
                    f"{len(cfg.allowed_email_set)} allowed emails or an invite"
                    if cfg.invite_only
                    else "Anyone",
                    "INVITE_ONLY",
                ),
                secret("Guest mode key", cfg.guest_signing_key, "GUEST_SIGNING_KEY", False),
            ],
        ),
        (
            "AI",
            [
                info("Writing models, in order", chain, "GENERATION_MODELS"),
                info("Small jobs", light, "GENERATION_MODELS_LIGHT"),
                secret("Gemini key", cfg.gemini_api_key, "GEMINI_API_KEY"),
                secret("Groq key (backup)", cfg.groq_api_key, "GROQ_API_KEY", False),
                secret(
                    "OpenRouter key (backup)", cfg.openrouter_api_key, "OPENROUTER_API_KEY", False
                ),
                secret(
                    "Users' own keys can be saved",
                    cfg.ai_key_encryption_keys,
                    "AI_KEY_ENCRYPTION_KEYS",
                    False,
                ),
                info(
                    "Daily limits per person",
                    f"{cfg.daily_draft_limit} drafts · {cfg.transcribe_daily_limit} voice notes",
                    "DAILY_DRAFT_LIMIT, TRANSCRIBE_DAILY_LIMIT",
                ),
                info(
                    "Embeddings for your posts",
                    f"{cfg.embedding_model}, {cfg.embedding_dimensions} dims",
                ),
                info(
                    "Embeddings for the inspiration pool",
                    cfg.local_embedding_model,
                    "LOCAL_EMBEDDING_MODEL",
                ),
            ],
        ),
        (
            "Connections",
            [
                {
                    "label": "Telegram bot",
                    "ok": True if cfg.telegram_enabled else None,
                    "value": f"On (@{cfg.telegram_bot_username})"
                    if cfg.telegram_enabled
                    else "Off",
                    "hint": "TELEGRAM_BOT_TOKEN, TELEGRAM_BOT_USERNAME, TELEGRAM_WEBHOOK_SECRET",
                },
                {
                    "label": "GitHub",
                    "ok": True if cfg.github_enabled else None,
                    "value": (
                        (
                            "On, with the GitHub App"
                            if cfg.github_app_enabled
                            else "On, sign-in only"
                        )
                        if cfg.github_enabled
                        else "Off"
                    ),
                    "hint": "GITHUB_CLIENT_ID, GITHUB_APP_ID",
                },
            ],
        ),
    ]


# --- Users (migration 0028). Acting on an account needs a super admin; the database says so.

UNTIL_LIFTED = datetime(9999, 12, 31, tzinfo=UTC)

_REFUSALS = {
    "you can't do this to your own account": (
        "own_account",
        "You can't do this to your own account.",
    ),
    "remove their admin access first": ("is_admin", "Remove their admin access first."),
    "pick a time in the future": ("bad_time", "Pick a time in the future."),
    "super admins only": ("super_only", "Only a super admin can do this."),
}


def _act(user_id: uuid.UUID, sql: str, params: dict[str, Any]):
    """Run an admin function, turning the database's refusals into answers a person can read."""
    try:
        return _call(user_id, sql, params)
    except DBAPIError as e:
        msg = _message(e)
        if isinstance(e.orig, NoDataFound):
            raise AppError("not_found", "That account doesn't exist any more.", 404) from e
        if msg in _REFUSALS:
            code, text_ = _REFUSALS[msg]
            raise AppError(code, text_, 403 if code == "super_only" else 409) from e
        raise


def users(
    user_id: uuid.UUID, query: str | None, limit: int, offset: int
) -> tuple[list[dict[str, Any]], int]:
    rows = [
        dict(r._mapping)
        for r in _call(
            user_id,
            "SELECT * FROM admin_users(:q, :limit, :offset)",
            {"q": query, "limit": limit, "offset": offset},
        )
    ]
    total = rows[0].pop("total") if rows else 0
    for r in rows[1:]:
        r.pop("total")
    return rows, total


def user(user_id: uuid.UUID, target: uuid.UUID) -> dict[str, Any]:
    return _act(user_id, "SELECT admin_user(:t)", {"t": target})[0][0]


def set_role(user_id: uuid.UUID, target: uuid.UUID, role: str | None) -> None:
    _act(user_id, "SELECT admin_set_role(:t, :r)", {"t": target, "r": role})


def suspend(user_id: uuid.UUID, target: uuid.UUID, until: datetime | None) -> None:
    _act(user_id, "SELECT admin_suspend(:t, :u)", {"t": target, "u": until})


def delete_user(user_id: uuid.UUID, target: uuid.UUID) -> None:
    _act(user_id, "SELECT admin_delete_user(:t)", {"t": target})


# --- Feedback (migration 0029). Any admin may answer it.


def feedback(
    user_id: uuid.UUID, status: str | None, limit: int, offset: int
) -> tuple[list[dict[str, Any]], int]:
    rows = [
        dict(r._mapping)
        for r in _call(
            user_id,
            "SELECT * FROM admin_feedback(:s, :limit, :offset)",
            {"s": status, "limit": limit, "offset": offset},
        )
    ]
    total = rows[0]["total"] if rows else 0
    for r in rows:
        r.pop("total")
    return rows, total


def feedback_counts(user_id: uuid.UUID) -> dict[str, int]:
    return _call(user_id, "SELECT admin_feedback_counts()")[0][0]


def update_feedback(user_id: uuid.UUID, item: uuid.UUID, status: str, reply: str | None) -> None:
    try:
        _call(
            user_id,
            "SELECT admin_update_feedback(:i, :s, :r)",
            {"i": item, "s": status, "r": reply},
        )
    except DBAPIError as e:
        if isinstance(e.orig, NoDataFound):
            raise AppError("not_found", "That feedback doesn't exist any more.", 404) from e
        raise


def ai(user_id: uuid.UUID, days: int) -> dict[str, Any]:
    """FR-57: the AI's last `days` UTC days from `ai_calls` (migration 0030)."""
    return _call(user_id, "SELECT admin_ai(:d)", {"d": days})[0][0]


def errors(user_id: uuid.UUID, days: int) -> dict[str, Any]:
    """NFR-20: unexpected server errors of the last `days` UTC days (migration 0032)."""
    return _call(user_id, "SELECT admin_errors(:d)", {"d": days})[0][0]
