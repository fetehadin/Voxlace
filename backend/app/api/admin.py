"""The admin panel (FR-57). Admins only; everyone else gets 404, as if it didn't exist.

The database checks the role again in every admin function (migration 0027), so this router's
check is the first of two, not the only one.
"""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, Query, Response

from app.core.auth import current_user
from app.core.errors import AppError
from app.schemas import (
    AdminAIOut,
    AdminErrorsOut,
    AdminFeedbackListOut,
    AdminFeedbackOut,
    AdminFeedbackPatchIn,
    AdminOverviewOut,
    AdminRoleIn,
    AdminSuspendIn,
    AdminUserOut,
    AdminUsersOut,
    AuditLogOut,
    FeedbackCountsOut,
    SystemOut,
)
from app.services import admin

router = APIRouter(prefix="/admin", tags=["admin"])


@dataclass(frozen=True)
class Admin:
    user_id: uuid.UUID
    role: str  # "admin" | "super"


def require_admin(user_id: uuid.UUID = Depends(current_user)) -> Admin:
    role = admin.role_of(user_id)
    if role is None:
        raise admin.not_admin()
    return Admin(user_id, role)


def require_super(who: Admin = Depends(require_admin)) -> Admin:
    """Acting on accounts. The database refuses a regular admin too (migration 0028)."""
    if who.role != "super":
        raise AppError("super_only", "Only a super admin can do this.", 403)
    return who


@router.get("/overview", response_model=AdminOverviewOut)
def get_overview(who: Admin = Depends(require_admin)) -> AdminOverviewOut:
    return AdminOverviewOut(**admin.overview(who.user_id))


@router.get("/audit", response_model=AuditLogOut)
def get_audit(
    who: Admin = Depends(require_admin),
    before: int | None = None,
    target: uuid.UUID | None = None,
    limit: int = Query(100, ge=1, le=500),
) -> AuditLogOut:
    entries = admin.audit_log(who.user_id, limit, before, target)
    more = len(entries) == limit
    return AuditLogOut(entries=entries, next_before=entries[-1]["id"] if more else None)


@router.get("/system", response_model=SystemOut)
def get_system(who: Admin = Depends(require_admin)) -> SystemOut:
    groups = admin.system_checks(who.user_id)
    return SystemOut(groups=[{"title": t, "checks": c} for t, c in groups])


@router.get("/users", response_model=AdminUsersOut)
def get_users(
    who: Admin = Depends(require_admin),
    q: str | None = Query(None, max_length=200),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
) -> AdminUsersOut:
    rows, total = admin.users(who.user_id, q, limit, offset)
    return AdminUsersOut(users=rows, total=total)


@router.get("/users/{target}", response_model=AdminUserOut)
def get_user(target: uuid.UUID, who: Admin = Depends(require_admin)) -> AdminUserOut:
    return AdminUserOut(**admin.user(who.user_id, target))


@router.put("/users/{target}/role", response_model=AdminUserOut)
def put_role(
    target: uuid.UUID, body: AdminRoleIn, who: Admin = Depends(require_super)
) -> AdminUserOut:
    admin.set_role(who.user_id, target, body.role)
    return AdminUserOut(**admin.user(who.user_id, target))


DURATIONS = {"1d": timedelta(days=1), "7d": timedelta(days=7), "30d": timedelta(days=30)}


@router.post("/users/{target}/suspend", response_model=AdminUserOut)
def post_suspend(
    target: uuid.UUID, body: AdminSuspendIn, who: Admin = Depends(require_super)
) -> AdminUserOut:
    until = (
        admin.UNTIL_LIFTED
        if body.duration == "forever"
        else datetime.now(UTC) + DURATIONS[body.duration]
    )
    admin.suspend(who.user_id, target, until)
    return AdminUserOut(**admin.user(who.user_id, target))


@router.delete("/users/{target}/suspend", response_model=AdminUserOut)
def delete_suspend(target: uuid.UUID, who: Admin = Depends(require_super)) -> AdminUserOut:
    admin.suspend(who.user_id, target, None)
    return AdminUserOut(**admin.user(who.user_id, target))


@router.delete("/users/{target}", status_code=204)
def delete_user(target: uuid.UUID, who: Admin = Depends(require_super)) -> Response:
    """Removes the account and everything in it, like DELETE /me. The login at Supabase stays,
    so they could sign up again: suspend instead to keep someone out."""
    admin.delete_user(who.user_id, target)
    return Response(status_code=204)


@router.get("/feedback/counts", response_model=FeedbackCountsOut)
def get_feedback_counts(who: Admin = Depends(require_admin)) -> FeedbackCountsOut:
    """FR-64: the inbox badge and the Overview's "n new pieces of feedback" banner."""
    return FeedbackCountsOut(**admin.feedback_counts(who.user_id))


@router.get("/feedback", response_model=AdminFeedbackListOut)
def get_feedback(
    who: Admin = Depends(require_admin),
    status: str | None = Query(None, pattern="^(new|in_progress|resolved|archived)$"),
    limit: int = Query(100, ge=1, le=500),
    offset: int = Query(0, ge=0),
) -> AdminFeedbackListOut:
    items, total = admin.feedback(who.user_id, status, limit, offset)
    return AdminFeedbackListOut(items=items, total=total)


@router.patch("/feedback/{item}", response_model=AdminFeedbackOut)
def patch_feedback(
    item: uuid.UUID, body: AdminFeedbackPatchIn, who: Admin = Depends(require_admin)
) -> AdminFeedbackOut:
    """Sets the status and, optionally, the reply the sender sees."""
    admin.update_feedback(who.user_id, item, body.status, body.reply)
    items, _ = admin.feedback(who.user_id, None, 500, 0)
    return AdminFeedbackOut(**next(i for i in items if i["id"] == item))


@router.get("/ai", response_model=AdminAIOut)
def get_ai(who: Admin = Depends(require_admin), days: int = Query(14, ge=1, le=90)) -> AdminAIOut:
    """FR-57: calls, failures, models, jobs and errors from `ai_calls`. Never any text."""
    return AdminAIOut(**admin.ai(who.user_id, days))


@router.get("/errors", response_model=AdminErrorsOut)
def get_errors(
    who: Admin = Depends(require_admin), days: int = Query(14, ge=1, le=90)
) -> AdminErrorsOut:
    """NFR-20: crashes per day, the most common ones, and the latest 30, each with the
    reference the user saw. Type and code location only, never the error's message."""
    return AdminErrorsOut(**admin.errors(who.user_id, days))
