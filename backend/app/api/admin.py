"""The admin panel (FR-57). Admins only; everyone else gets 404, as if it didn't exist.

The database checks the role again in every admin function (migration 0027), so this router's
check is the first of two, not the only one.
"""

import uuid
from dataclasses import dataclass

from fastapi import APIRouter, Depends, Query

from app.core.auth import current_user
from app.schemas import AdminOverviewOut, AuditLogOut, SystemOut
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
