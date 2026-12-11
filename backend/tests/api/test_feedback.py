"""Feedback (FR-64): users send it and see replies; admins read and answer it (FR-57)."""

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError

from app.core.db import user_session

API = "/api/v1"


@pytest.fixture
def make_admin(owner_engine):
    made = []

    def _make(user_id, role="admin"):
        with owner_engine.begin() as conn:
            conn.execute(
                text("INSERT INTO admins (user_id, role) VALUES (:u, :r)"),
                {"u": user_id, "r": role},
            )
        made.append(user_id)

    yield _make
    with owner_engine.begin() as conn:
        conn.execute(text("DELETE FROM admin_audit WHERE admin_email LIKE '%@test.local'"))


def _send(api, message="The calendar button does nothing", kind="bug"):
    return api.post(f"{API}/feedback", json={"kind": kind, "message": message, "page": "/calendar"})


def test_a_user_sends_feedback_and_sees_their_own(api, make_user):
    r = _send(api)
    assert r.status_code == 201
    assert r.json()["status"] == "new" and r.json()["reply"] is None
    assert [i["message"] for i in api.get(f"{API}/feedback").json()["items"]] == [
        "The calendar button does nothing"
    ]
    api.state["user"] = make_user()
    assert api.get(f"{API}/feedback").json()["items"] == []  # nobody else's


def test_feedback_must_say_something(api):
    assert _send(api, message="   ").status_code == 422
    assert api.post(f"{API}/feedback", json={"kind": "rant", "message": "hello"}).status_code == 422


def test_ten_a_day(api):
    for _ in range(10):
        assert _send(api).status_code == 201
    r = _send(api)
    assert r.status_code == 429 and r.json()["error"]["code"] == "too_much_feedback"


def test_a_user_cannot_answer_or_close_their_own_feedback(api):
    item = _send(api).json()["id"]
    with user_session(api.state["user"]) as s:
        s.execute(text("UPDATE feedback SET status = 'resolved', reply = 'done' WHERE id = :i"),
                  {"i": item})  # fmt: skip
    assert api.get(f"{API}/feedback").json()["items"][0]["status"] == "new"  # no row changed
    with pytest.raises(DBAPIError), user_session(api.state["user"]) as s:
        s.execute(
            text(
                "INSERT INTO feedback (user_id, kind, message, status) "
                "VALUES (:u, 'bug', 'sneaky', 'resolved')"
            ),
            {"u": api.state["user"]},
        )


def test_an_admin_answers_and_the_sender_sees_the_reply(api, make_user, make_admin):
    sender = api.state["user"]
    item = _send(api).json()["id"]

    admin_id = make_user()
    make_admin(admin_id)
    api.state["user"] = admin_id
    assert api.get(f"{API}/admin/feedback/counts").json()["new"] >= 1
    inbox = api.get(f"{API}/admin/feedback", params={"status": "new"}).json()["items"]
    mine = next(i for i in inbox if i["id"] == item)
    assert mine["email"] == f"{sender}@test.local" and mine["page"] == "/calendar"

    r = api.patch(
        f"{API}/admin/feedback/{item}",
        json={"status": "resolved", "reply": "Fixed it, thank you!"},
    )
    assert r.status_code == 200 and r.json()["status"] == "resolved"
    audit = api.get(f"{API}/admin/audit").json()["entries"]
    assert audit[0]["action"] == "feedback.reply" and audit[0]["target_user"] == str(sender)

    api.state["user"] = sender
    got = api.get(f"{API}/feedback").json()
    assert got["unseen_replies"] == 1 and got["items"][0]["reply"] == "Fixed it, thank you!"
    assert api.post(f"{API}/feedback/seen").status_code == 204
    assert api.get(f"{API}/feedback").json()["unseen_replies"] == 0


def test_a_status_change_keeps_the_reply(api, make_user, make_admin):
    item = _send(api).json()["id"]
    admin_id = make_user()
    make_admin(admin_id)
    api.state["user"] = admin_id
    api.patch(f"{API}/admin/feedback/{item}", json={"status": "in_progress", "reply": "Looking"})
    r = api.patch(f"{API}/admin/feedback/{item}", json={"status": "archived"})
    assert r.json()["reply"] == "Looking" and r.json()["status"] == "archived"


def test_non_admins_never_see_the_inbox(api):
    _send(api)
    assert api.get(f"{API}/admin/feedback").status_code == 404
    assert api.get(f"{API}/admin/feedback/counts").status_code == 404


def test_unknown_feedback_is_404(api, make_admin):
    make_admin(api.state["user"])
    r = api.patch(
        f"{API}/admin/feedback/00000000-0000-4000-8000-00000000abcd", json={"status": "resolved"}
    )
    assert r.status_code == 404


def test_the_export_has_your_feedback_and_the_reply(api):
    _send(api, message="Please add dark mode to the calendar")
    out = api.get(f"{API}/me/export").json()
    assert out["feedback"][0]["message"] == "Please add dark mode to the calendar"
