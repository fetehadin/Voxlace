"""Cards arrive one by one as they're ready (POST /threads/{id}/generate as a stream)."""

import json
import threading

from app.core.concurrency import ai_slots
from tests.api.test_drafting_workflow import ai as ai  # noqa: F401 (a fixture)
from tests.api.test_threads import API, start
from tests.db.test_drafting import SlowFirstAI, add_post

STREAM = {"Accept": "text/event-stream"}


def events(r) -> list[dict]:
    return [json.loads(line[6:]) for line in r.text.split("\n") if line.startswith("data: ")]


def two_platforms(api):
    user = api.state["user"]
    add_post(user, "x1", "A post on X about shipping.", platform="x")
    add_post(user, "l1", "A post on LinkedIn about shipping.", platform="linkedin")


def test_each_card_arrives_as_soon_as_it_is_written(api):
    two_platforms(api)
    api.state["ai"] = SlowFirstAI()  # X takes longer than LinkedIn
    t = start(api, "Shipped the search page for teachers today")
    r = api.post(
        f"{API}/threads/{t['id']}/generate", json={"platforms": ["x", "linkedin"]}, headers=STREAM
    )
    assert r.status_code == 201 and r.headers["content-type"].startswith("text/event-stream")
    first, second, done = events(r)
    # LinkedIn was ready first, so it's shown first, alone; X follows.
    assert first["platform"] == "linkedin"
    assert [d["platform"] for d in first["thread"]["drafts"]] == ["linkedin"]
    assert second["platform"] == "x"
    assert done["done"] is True and len(done["thread"]["drafts"]) == 2
    assert done["thread"]["failures"] == []
    assert not ai_slots()._running  # the AI slot was given back


def test_a_failed_platform_is_an_event_and_the_others_still_arrive(api, monkeypatch):
    from app.core.config import get_settings

    two_platforms(api)
    api.state["ai"] = SlowFirstAI()
    monkeypatch.setattr(get_settings(), "daily_draft_limit", 1)  # room for one draft only
    t = start(api, "Shipped the search page for teachers today")
    r = api.post(
        f"{API}/threads/{t['id']}/generate", json={"platforms": ["x", "linkedin"]}, headers=STREAM
    )
    *_, done = events(r)
    assert [d["platform"] for d in done["thread"]["drafts"]] == ["x"]
    assert [f["code"] for f in done["thread"]["failures"]] == ["daily_limit"]


def test_a_crash_while_writing_ends_the_stream_with_an_error_and_frees_the_slot(api, monkeypatch):
    from app.services import threads

    def broken(*a, **k):
        raise RuntimeError("bug")
        yield

    monkeypatch.setattr(threads, "generate_each", broken)
    t = start(api, "Shipped the search page for teachers today")
    r = api.post(f"{API}/threads/{t['id']}/generate", json={"platforms": ["x"]}, headers=STREAM)
    [only] = events(r)
    assert only["error"]["code"] == "internal_error"
    assert "bug" not in r.text
    assert not ai_slots()._running


def test_the_cards_are_saved_even_if_nobody_reads_the_stream(api):
    """Stop, or a closed tab: the writing goes on and the cards are there on the next visit."""

    two_platforms(api)
    api.state["ai"] = SlowFirstAI()
    t = start(api, "Shipped the search page for teachers today")
    with api.stream(
        "POST", f"{API}/threads/{t['id']}/generate", json={"platforms": ["x", "linkedin"]},
        headers=STREAM,
    ) as r:  # fmt: skip
        assert r.status_code == 201
        next(r.iter_lines())  # the stream began; then the reader walks away
    for _ in range(50):
        drafts = api.get(f"{API}/threads/{t['id']}").json()["drafts"]
        if len(drafts) == 2:
            break
        threading.Event().wait(0.1)
    assert sorted(d["platform"] for d in drafts) == ["linkedin", "x"]
    for _ in range(50):
        if not ai_slots()._running:
            break
        threading.Event().wait(0.1)
    assert not ai_slots()._running


def test_a_question_is_still_plain_json(api, ai):
    t = start(api, "Today I shipped")
    r = api.post(
        f"{API}/threads/{t['id']}/generate", json={"platforms": ["x", "linkedin"]}, headers=STREAM
    )
    assert r.status_code == 200 and r.headers["content-type"] == "application/json"
    assert r.json()["question"]["kind"] == "shipped"
    assert not ai_slots()._running


def test_without_the_stream_header_nothing_changes(api):
    two_platforms(api)
    api.state["ai"] = SlowFirstAI()
    t = start(api, "Shipped the search page for teachers today")
    r = api.post(f"{API}/threads/{t['id']}/generate", json={"platforms": ["x", "linkedin"]})
    assert r.status_code == 201
    assert [d["platform"] for d in r.json()["drafts"]] == ["x", "linkedin"]  # order asked
