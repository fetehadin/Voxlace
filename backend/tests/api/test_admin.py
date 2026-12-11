"""The admin panel (FR-57): only admins get in, and the database checks again."""

import pytest
from psycopg.errors import InsufficientPrivilege
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError, ProgrammingError

from app import dev
from app.core.db import user_session


@pytest.fixture
def make_admin(owner_engine):
    def _make(user_id, role="admin"):
        with owner_engine.begin() as conn:
            conn.execute(
                text("INSERT INTO admins (user_id, role) VALUES (:u, :r)"),
                {"u": user_id, "r": role},
            )

    return _make


def _draft(owner_engine, user_id, platform="x", posted=False):
    with owner_engine.begin() as conn:
        conn.execute(
            text(
                "INSERT INTO drafts (user_id, platform, topic, status, published_at) "
                "VALUES (:u, :p, 't', :s, CASE WHEN :posted THEN now() END)"
            ),
            {
                "u": user_id,
                "p": platform,
                "s": "published" if posted else "draft",
                "posted": posted,
            },
        )


@pytest.mark.parametrize(
    "path", ["/api/v1/admin/overview", "/api/v1/admin/audit", "/api/v1/admin/system"]
)
def test_a_non_admin_gets_404(api, path):
    r = api.get(path)
    assert r.status_code == 404
    assert r.json()["error"]["code"] == "not_found"


def test_me_says_whether_you_are_an_admin(api, make_admin):
    assert api.get("/api/v1/me").json()["admin_role"] is None
    make_admin(api.state["user"], "super")
    assert api.get("/api/v1/me").json()["admin_role"] == "super"


def test_the_overview_counts_every_user(api, make_user, make_admin, owner_engine):
    make_admin(api.state["user"])
    other = make_user()
    _draft(owner_engine, other, "linkedin", posted=True)
    _draft(owner_engine, other, "x")

    r = api.get("/api/v1/admin/overview")
    assert r.status_code == 200
    body = r.json()
    assert body["accounts"] >= 2
    assert body["drafts"] >= 2 and body["posted"] >= 1
    assert body["drafts_by_platform"]["linkedin"] >= 1
    assert body["admins"] >= 1
    assert len(body["daily"]) == 30


def test_visits_count_active_people(api, make_admin):
    make_admin(api.state["user"])
    before = api.get("/api/v1/admin/overview").json()
    assert api.post("/api/v1/me/visit").status_code == 204
    assert api.post("/api/v1/me/visit").status_code == 204
    after = api.get("/api/v1/admin/overview").json()
    assert after["active_today"] == before["active_today"] + 1
    assert after["daily"][-1]["visits"] == before["daily"][-1]["visits"] + 2


def test_the_database_refuses_a_non_admin_even_without_the_api_check(make_user):
    """The second gate: a forgotten `require_admin` still can't leak the numbers."""
    with pytest.raises(DBAPIError) as e, user_session(make_user()) as s:
        s.execute(text("SELECT admin_overview()"))
    assert isinstance(e.value.orig, InsufficientPrivilege)


def test_the_app_role_cannot_read_or_add_admins(make_user, make_admin):
    """Migration 0027 revokes the grants; RLS with no policy is the backstop if one came back
    (the test database re-grants every table, so this checks the backstop)."""
    uid = make_user()
    make_admin(make_user(), "super")
    with user_session(uid) as s:
        try:
            assert s.scalar(text("SELECT count(*) FROM admins")) == 0
        except ProgrammingError:
            pass  # no grant at all: even better
    with pytest.raises(DBAPIError), user_session(uid) as s:
        s.execute(text("INSERT INTO admins (user_id, role) VALUES (:u, 'super')"), {"u": uid})


def test_visits_are_private_to_each_user(api, make_user):
    api.post("/api/v1/me/visit")
    with user_session(make_user()) as s:
        assert s.scalar(text("SELECT count(*) FROM usage_daily")) == 0


def test_make_admin_command_grants_and_logs(api, owner_engine, capsys):
    uid = api.state["user"]
    dev.make_admin(f"{uid}@test.local", "super")
    assert "now super" in capsys.readouterr().out
    assert api.get("/api/v1/me").json()["admin_role"] == "super"

    entries = api.get("/api/v1/admin/audit").json()["entries"]
    mine = [e for e in entries if e["target_user"] == str(uid)]
    assert mine[0]["action"] == "admin.grant"
    assert mine[0]["admin_email"] == "server command"
    assert mine[0]["details"] == {"role": "super"}

    dev.make_admin(f"{uid}@test.local", None)
    assert api.get("/api/v1/me").json()["admin_role"] is None
    with owner_engine.begin() as conn:
        conn.execute(text("DELETE FROM admin_audit WHERE target_user = :u"), {"u": uid})


def test_make_admin_command_needs_an_existing_account(capsys):
    dev.make_admin("nobody@nowhere.test", "admin")
    assert "No account" in capsys.readouterr().out


def test_system_says_whether_secrets_are_set_never_their_value(api, make_admin, monkeypatch):
    from app.core.config import get_settings

    make_admin(api.state["user"])
    monkeypatch.setattr(get_settings(), "gemini_api_key", "sk-very-secret")
    r = api.get("/api/v1/admin/system")
    assert r.status_code == 200
    assert "sk-very-secret" not in r.text
    checks = {c["label"]: c for g in r.json()["groups"] for c in g["checks"]}
    assert checks["Gemini key"] == {
        "label": "Gemini key",
        "ok": True,
        "value": "Set",
        "hint": "GEMINI_API_KEY",
    }
    assert checks["Database answered in"]["value"].endswith(" ms")


def test_the_ai_tab_counts_calls_per_model_and_error(api, make_admin, owner_engine):
    make_admin(api.state["user"])
    with owner_engine.begin() as conn:
        for ok, err in (
            (True, None),
            (False, "429: quota exceeded"),
            (False, "429: quota exceeded"),
        ):
            conn.execute(
                text(
                    "INSERT INTO ai_calls (id, user_id, purpose, kind, ok, provider, model, "
                    "key_source, error, attempts, routes_tried, latency_ms) VALUES "
                    "(gen_random_uuid(), :u, 'draft', 'generate', :ok, 'google', 'test-model-x', "
                    "'default', :err, 1, 1, 900)"
                ),
                {"u": api.state["user"], "ok": ok, "err": err},
            )
    r = api.get("/api/v1/admin/ai", params={"days": 7})
    assert r.status_code == 200
    body = r.json()
    assert len(body["daily"]) == 7 and body["daily"][-1]["calls"] >= 3
    model = next(m for m in body["models"] if m["model"] == "test-model-x")
    assert model["calls"] == 3 and model["failed"] == 2 and model["median_ms"] == 900
    assert any(e["error"] == "429: quota exceeded" and e["calls"] >= 2 for e in body["errors"])


def test_the_ai_tab_is_admins_only(api):
    assert api.get("/api/v1/admin/ai").status_code == 404
