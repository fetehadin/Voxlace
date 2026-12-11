"""Admin users (FR-57): list, one person's counts, roles, suspend and delete."""

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.auth import current_user
from app.core.db import user_session
from app.core.errors import AppError


@pytest.fixture
def make_admin(owner_engine):
    def _make(user_id, role="admin"):
        with owner_engine.begin() as conn:
            conn.execute(
                text("INSERT INTO admins (user_id, role) VALUES (:u, :r)"),
                {"u": user_id, "r": role},
            )

    return _make


@pytest.fixture(autouse=True)
def _clean_audit(owner_engine):
    yield
    with owner_engine.begin() as conn:
        conn.execute(text("DELETE FROM admin_audit WHERE admin_email LIKE '%@test.local'"))


def test_admins_see_the_list_and_one_persons_counts(api, make_user, make_admin, owner_engine):
    make_admin(api.state["user"])
    other = make_user()
    with owner_engine.begin() as conn:
        conn.execute(
            text("INSERT INTO drafts (user_id, platform, topic) VALUES (:u, 'x', 'secret topic')"),
            {"u": other},
        )

    r = api.get("/api/v1/admin/users", params={"q": str(other)[:13]})
    assert r.status_code == 200
    body = r.json()
    assert body["total"] == 1
    assert body["users"][0]["id"] == str(other) and body["users"][0]["drafts"] == 1

    one = api.get(f"/api/v1/admin/users/{other}")
    assert one.status_code == 200
    assert one.json()["drafts"] == 1 and one.json()["role"] is None
    assert "secret topic" not in one.text  # counts only, never what they wrote


def test_search_treats_percent_as_a_letter(api, make_admin):
    make_admin(api.state["user"])
    assert api.get("/api/v1/admin/users", params={"q": "%"}).json()["total"] == 0


def test_a_regular_admin_cannot_act_on_accounts(api, make_user, make_admin):
    make_admin(api.state["user"], "admin")
    other = make_user()
    for r in (
        api.put(f"/api/v1/admin/users/{other}/role", json={"role": "admin"}),
        api.post(f"/api/v1/admin/users/{other}/suspend", json={"duration": "1d"}),
        api.delete(f"/api/v1/admin/users/{other}"),
    ):
        assert r.status_code == 403
        assert r.json()["error"]["code"] == "super_only"


def test_the_database_refuses_a_regular_admin_too(make_user, make_admin):
    me, other = make_user(), make_user()
    make_admin(me, "admin")
    with pytest.raises(DBAPIError, match="super admins only"), user_session(me) as s:
        s.execute(text("SELECT admin_delete_user(:u)"), {"u": other})


def test_a_super_admin_gives_and_takes_admin_access(api, make_user, make_admin):
    make_admin(api.state["user"], "super")
    other = make_user()
    r = api.put(f"/api/v1/admin/users/{other}/role", json={"role": "super"})
    assert r.status_code == 200 and r.json()["role"] == "super"
    r = api.put(f"/api/v1/admin/users/{other}/role", json={"role": None})
    assert r.json()["role"] is None

    actions = [e["action"] for e in api.get("/api/v1/admin/audit").json()["entries"]
               if e["target_user"] == str(other)]  # fmt: skip
    assert actions[:2] == ["admin.revoke", "admin.grant"]


def test_nobody_changes_their_own_role(api, make_admin):
    make_admin(api.state["user"], "super")
    r = api.put(f"/api/v1/admin/users/{api.state['user']}/role", json={"role": None})
    assert r.status_code == 409 and r.json()["error"]["code"] == "own_account"


def test_admins_must_lose_access_before_suspend_or_delete(api, make_user, make_admin):
    make_admin(api.state["user"], "super")
    other = make_user()
    make_admin(other, "admin")
    assert api.delete(f"/api/v1/admin/users/{other}").json()["error"]["code"] == "is_admin"
    r = api.post(f"/api/v1/admin/users/{other}/suspend", json={"duration": "7d"})
    assert r.json()["error"]["code"] == "is_admin"


def test_suspending_locks_the_account_until_lifted(api, make_user, make_admin, monkeypatch):
    make_admin(api.state["user"], "super")
    other = make_user()
    r = api.post(f"/api/v1/admin/users/{other}/suspend", json={"duration": "forever"})
    assert r.status_code == 200
    assert r.json()["suspended_until"].startswith("9999-12-31")

    # The real login dependency (not the test override) refuses them.
    from app.core import auth

    monkeypatch.setattr(
        auth, "identity", lambda authorization=None: auth.Identity(other, f"{other}@test.local")
    )
    monkeypatch.setattr(auth, "admit_if_allowed", lambda who: True)
    with pytest.raises(AppError) as e:
        current_user("Bearer x")
    assert e.value.code == "account_suspended"

    assert api.delete(f"/api/v1/admin/users/{other}/suspend").json()["suspended_until"] is None
    assert current_user("Bearer x") == other


def test_a_user_cannot_lift_their_own_suspension(api, make_user, make_admin):
    make_admin(api.state["user"], "super")
    other = make_user()
    api.post(f"/api/v1/admin/users/{other}/suspend", json={"duration": "1d"})
    with pytest.raises(DBAPIError, match="only an admin"), user_session(other) as s:
        s.execute(text("UPDATE users SET suspended_until = NULL WHERE id = :u"), {"u": other})


def test_me_says_when_you_are_suspended(api, owner_engine):
    with owner_engine.begin() as conn:
        conn.execute(
            text("UPDATE users SET suspended_until = now() + interval '1 day' WHERE id = :u"),
            {"u": api.state["user"]},
        )
    assert api.get("/api/v1/me").json()["suspended_until"] is not None


def test_deleting_an_account_removes_it_and_keeps_the_audit_line(
    api, make_user, make_admin, owner_engine
):
    make_admin(api.state["user"], "super")
    other = make_user()
    assert api.delete(f"/api/v1/admin/users/{other}").status_code == 204
    assert api.get(f"/api/v1/admin/users/{other}").status_code == 404
    with owner_engine.connect() as conn:
        assert conn.scalar(text("SELECT count(*) FROM users WHERE id = :u"), {"u": other}) == 0
    entry = next(
        e
        for e in api.get("/api/v1/admin/audit").json()["entries"]
        if e["target_user"] == str(other)
    )
    assert entry["action"] == "user.delete"
    assert entry["target_email"] == f"{other}@test.local" and entry["target_exists"] is False


def test_a_non_admin_cannot_see_users(api, make_user):
    assert api.get("/api/v1/admin/users").status_code == 404
    assert api.get(f"/api/v1/admin/users/{make_user()}").status_code == 404
