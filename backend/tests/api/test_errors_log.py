"""Unexpected errors are logged for admins, by reference only (NFR-20, migration 0032)."""

import pytest
from sqlalchemy import text

from app.core.db import user_session

SECRET = "my private post text and gsk_notarealkey"


def crash():
    raise ValueError(SECRET)


@pytest.fixture
def make_admin(owner_engine):
    def _make(user_id):
        with owner_engine.begin() as conn:
            conn.execute(text("INSERT INTO admins (user_id, role) VALUES (:u, 'admin')"),
                         {"u": user_id})  # fmt: skip

    return _make


@pytest.fixture
def crashing(api):
    api.app.add_api_route("/api/v1/crash/{item_id}", lambda item_id: crash(), methods=["POST"])
    return api


def test_every_response_carries_a_request_id(api):
    r = api.get("/api/v1/health")
    assert len(r.headers["x-request-id"]) == 12
    assert r.headers["x-request-id"] != api.get("/api/v1/health").headers["x-request-id"]


def test_a_crash_gives_the_user_a_reference_and_logs_only_where_it_happened(crashing, owner_engine):
    r = crashing.post("/api/v1/crash/42")
    assert r.status_code == 500
    body = r.json()["error"]
    rid = body["request_id"]
    assert body["code"] == "internal_error" and f"(Reference: {rid})" in body["message"]
    assert r.headers["x-request-id"] == rid
    assert SECRET not in r.text
    with owner_engine.connect() as conn:
        row = conn.execute(text("SELECT * FROM app_errors WHERE request_id = :r"), {"r": rid})
        row = row.mappings().one()
    assert row["method"] == "POST" and row["status"] == 500
    assert row["route"] == "/api/v1/crash/{item_id}"  # the template, not the id
    assert row["error_type"] == "ValueError"
    assert (
        row["location"].startswith("tests/api/test_errors_log.py:")
        or " in crash" in (row["location"])
    )
    assert SECRET not in str(dict(row))


def test_admins_see_errors_and_nobody_else_can_read_them(crashing, make_admin, make_user):
    rid = crashing.post("/api/v1/crash/1").json()["error"]["request_id"]
    assert crashing.get("/api/v1/admin/errors").status_code == 404  # not an admin yet
    with user_session(make_user()) as s:  # insert-only policy: the app role reads nothing
        assert s.execute(text("SELECT count(*) FROM app_errors")).scalar() == 0
    make_admin(crashing.state["user"])
    data = crashing.get("/api/v1/admin/errors?days=7").json()
    assert data["days"] == 7 and data["total"] >= 1 and len(data["daily"]) == 7
    assert data["recent"][0]["request_id"] == rid
    assert data["kinds"][0]["error_type"] == "ValueError"
    assert SECRET not in str(data)


def test_a_broken_error_log_never_turns_one_error_into_two(crashing, monkeypatch):
    from app.services import app_errors

    def no_db():
        raise RuntimeError("database down")

    monkeypatch.setattr(app_errors, "get_engine", no_db)
    r = crashing.post("/api/v1/crash/1")
    assert r.status_code == 500 and r.json()["error"]["code"] == "internal_error"


def test_the_location_names_our_code_and_skips_the_request_plumbing():
    """Wherever the code is installed (/app/app/... in Docker), our files show as app/...,
    and the middleware that wraps every request is never named as the place of a bug."""
    from app.services import app_errors

    def raise_in(path, line="raise KeyError('x')"):
        try:
            exec(compile(line, str(app_errors.APP_DIR / path), "exec"))
        except KeyError as e:
            return e

    inner = raise_in("services/drafting.py")
    assert app_errors.location(inner) == "app/services/drafting.py:1 in <module>"
    assert app_errors.error_type(inner) == "KeyError"
    # A bug in the plumbing itself, with no other code of ours involved, is still named.
    assert app_errors.location(raise_in("core/request_id.py")).startswith("app/core/request_id.py")
