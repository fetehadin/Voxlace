"""The chat board (FR-40, FR-46), notifications and reminders (FR-35, FR-42), the user's time
zone (NFR-16), delete forever, learning from published posts, and the embedding retry
(NFR-14)."""

import uuid
from datetime import UTC, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select, text

from app.ai.client import AIUnavailable
from app.core.db import user_session
from app.models import Draft, SourcePost
from app.services import notifications
from app.services.embedding import embed_in_background, users_waiting
from tests.api.conftest import FakeAI
from tests.api.test_api import upload
from tests.api.test_drafting_workflow import ScriptedAI
from tests.api.test_drafting_workflow import ai as ai  # noqa: F401 (a fixture)

API = "/api/v1"
WAITING = "UPDATE source_posts SET embedding = NULL, embedding_model = NULL WHERE user_id = :u"


def start(api, text="Finished the Telegram importer"):
    r = api.post(f"{API}/threads", json={"text": text})
    assert r.status_code == 201, r.text
    return r.json()


def generate(api, thread_id, platforms):
    r = api.post(f"{API}/threads/{thread_id}/generate", json={"platforms": platforms})
    assert r.status_code == 201, r.text
    return r.json()


# The chat board


def test_save_opens_a_thread_with_todays_checkin(api):
    t = start(api, "  Finished the Telegram importer\nand wrote tests  ")
    assert t["title"] == "Finished the Telegram importer"
    assert t["checkin_text"] == "Finished the Telegram importer\nand wrote tests"
    assert [(m["role"], m["card"]) for m in t["messages"]] == [("user", None)]
    checkins = api.get(f"{API}/checkins").json()["items"]
    assert [c["id"] for c in checkins] == [t["checkin_id"]]


def test_generate_adds_one_card_per_platform(api, ai):
    upload(api)  # Telegram posts only: LinkedIn drafts from the inspiration pool
    t = start(api)
    out = generate(api, t["id"], ["telegram", "linkedin"])
    cards = [m for m in out["messages"] if m["card"]]
    assert [c["card"]["number"] for c in cards] == [1, 1]  # version 1 of each draft
    assert [d["platform"] for d in out["drafts"]] == ["telegram", "linkedin"]
    assert out["drafts"][0]["thread_id"] == t["id"]
    assert out["failures"] == []
    # The check-in is the topic of every draft in the thread.
    assert "Finished the Telegram importer" in ai.prompts[-1][1]


def test_a_platform_that_fails_is_reported_and_the_others_arrive(api, monkeypatch):
    upload(api)
    t = start(api)
    real = FakeAI.generate

    def busy_on_linkedin(self, prompt, purpose="draft", temperature=0.9):
        if "LinkedIn" in prompt:
            raise AIUnavailable("all models failed")
        return real(self, prompt, purpose, temperature)

    monkeypatch.setattr(FakeAI, "generate", busy_on_linkedin)
    out = generate(api, t["id"], ["telegram", "linkedin"])
    assert [d["platform"] for d in out["drafts"]] == ["telegram"]
    assert [(f["platform"], f["code"]) for f in out["failures"]] == [("linkedin", "ai_unavailable")]


def test_each_revision_is_a_new_full_card_in_the_thread(api, ai):
    upload(api)
    t = start(api)
    draft_id = generate(api, t["id"], ["telegram"])["drafts"][0]["id"]
    ai.replies.append("Shorter now.")
    api.post(f"{API}/drafts/{draft_id}/revise", json={"instruction": "Shorter"})
    api.patch(f"{API}/drafts/{draft_id}", json={"text": "Fixed by hand."})

    thread = api.get(f"{API}/threads/{t['id']}").json()
    lines = [(m["role"], m["text"], m["card"] and m["card"]["number"]) for m in thread["messages"]]
    assert lines == [
        ("user", "Finished the Telegram importer", None),
        ("assistant", "", 1),
        ("user", "Shorter", None),
        ("assistant", "v2: Shorter", 2),
        ("user", "Edited by hand", 3),
    ]
    assert thread["messages"][3]["card"]["text"] == "Shorter now."
    assert thread["drafts"][0]["text"] == "Fixed by hand."


def test_a_version_for_another_platform_is_a_new_draft_in_the_same_thread(api, ai):
    upload(api)
    upload(api, name="linkedin/Shares.csv", platform="linkedin")
    t = start(api)
    source = generate(api, t["id"], ["telegram"])["drafts"][0]
    r = api.post(f"{API}/drafts/{source['id']}/convert", json={"platform": "linkedin"})
    assert r.status_code == 201, r.text
    out = r.json()
    assert [d["platform"] for d in out["drafts"]] == ["telegram", "linkedin"]
    assert out["messages"][-2]["text"] == "Make a LinkedIn version"
    assert out["messages"][-1]["card"]["number"] == 1
    purpose, prompt = ai.prompts[-1]
    assert "already written for another platform" in prompt and source["text"] in prompt
    with user_session(api.state["user"]) as s:
        new = s.get(Draft, out["drafts"][1]["id"])
        assert new.source_draft_id is not None and new.thread_id is not None
    # The original is untouched.
    assert api.get(f"{API}/drafts/{source['id']}").json()["text"] == source["text"]
    same = api.post(f"{API}/drafts/{source['id']}/convert", json={"platform": "telegram"})
    assert same.status_code == 400


def test_typing_a_platform_version_in_the_chat_makes_that_draft(api, ai):
    upload(api)
    upload(api, name="linkedin/Shares.csv", platform="linkedin")
    t = start(api)
    source = generate(api, t["id"], ["telegram"])["drafts"][0]
    ai.replies.append("NEW: linkedin")
    r = api.post(f"{API}/drafts/{source['id']}/revise", json={"instruction": "a LinkedIn one too"})
    assert r.status_code == 200, r.text
    thread = api.get(f"{API}/threads/{t['id']}").json()
    assert [d["platform"] for d in thread["drafts"]] == ["telegram", "linkedin"]
    # The person's own words stay in the chat, then the new draft's card.
    assert thread["messages"][-2]["text"] == "a LinkedIn one too"
    assert thread["messages"][-1]["card"]["number"] == 1
    assert len(r.json()["versions"]) == 1  # the source draft is untouched


def test_asking_for_the_same_platform_says_so_and_changes_nothing(api, ai):
    upload(api)
    t = start(api)
    source = generate(api, t["id"], ["telegram"])["drafts"][0]
    ai.replies.append("NEW: telegram")
    d = api.post(f"{API}/drafts/{source['id']}/revise", json={"instruction": "telegram one"}).json()
    assert len(d["versions"]) == 1
    assert d["messages"][-1]["text"] == "This is the Telegram draft. Tell me what to change."


def test_threads_are_listed_newest_first_with_their_platforms(api, ai):
    upload(api)
    first = start(api, "Finished the Telegram importer")
    second = start(api, "Wrote the parser tests")
    generate(api, first["id"], ["telegram"])  # touching a thread moves it to the top
    items = api.get(f"{API}/threads").json()["items"]
    assert [(i["id"], i["platforms"]) for i in items] == [
        (first["id"], ["telegram"]),
        (second["id"], []),
    ]


def test_another_users_thread_is_not_found(api, ai, make_user):
    upload(api)
    t = start(api)
    draft_id = generate(api, t["id"], ["telegram"])["drafts"][0]["id"]
    api.state["user"] = make_user()
    assert api.get(f"{API}/threads/{t['id']}").status_code == 404
    assert (
        api.post(f"{API}/threads/{t['id']}/generate", json={"platforms": ["x"]}).status_code == 404
    )
    convert = api.post(f"{API}/drafts/{draft_id}/convert", json={"platform": "x"})
    assert convert.status_code == 404
    assert api.delete(f"{API}/drafts/{draft_id}").status_code == 404
    assert api.get(f"{API}/threads").json()["items"] == []


def test_a_failed_conversion_leaves_no_request_in_the_thread(api, ai, monkeypatch):
    upload(api)  # Telegram posts only, and no inspiration pool: nothing to learn X from
    monkeypatch.setattr("app.services.drafting.inspiration", lambda *_: [])
    t = start(api)
    source = generate(api, t["id"], ["telegram"])["drafts"][0]
    before = api.get(f"{API}/threads/{t['id']}").json()["messages"]
    r = api.post(f"{API}/drafts/{source['id']}/convert", json={"platform": "x"})
    assert r.status_code == 400, r.text
    assert api.get(f"{API}/threads/{t['id']}").json()["messages"] == before


# Time zone, notifications and reminders


def test_time_zone_is_saved_and_checked(api):
    assert api.get(f"{API}/me").json()["timezone"] == "UTC"
    r = api.patch(f"{API}/me", json={"timezone": "Africa/Addis_Ababa"})
    assert r.status_code == 200 and r.json()["timezone"] == "Africa/Addis_Ababa"
    assert api.patch(f"{API}/me", json={"timezone": "Mars/Base"}).status_code == 400


def test_a_new_checkin_defaults_to_the_users_own_day(api):
    api.patch(f"{API}/me", json={"timezone": "Pacific/Kiritimati"})  # UTC+14
    c = api.post(f"{API}/checkins", json={"text": "late night work"}).json()
    assert c["day"] == datetime.now(ZoneInfo("Pacific/Kiritimati")).date().isoformat()


def approved_at(api, when: datetime) -> str:
    upload(api)
    d = api.post(f"{API}/drafts/generate", json={"platform": "telegram", "topic": "x"}).json()
    api.patch(f"{API}/drafts/{d['id']}", json={"status": "approved"})
    with user_session(api.state["user"]) as s:  # the API refuses past times; set it directly
        s.get(Draft, d["id"]).scheduled_for = when
    return d["id"]


def test_a_post_is_due_around_its_time_then_missed(api):
    now = datetime.now(UTC)
    soon = approved_at(api, now + timedelta(minutes=5))
    gone = approved_at(api, now - timedelta(hours=2))
    n = api.get(f"{API}/me/notifications").json()
    assert [d["id"] for d in n["due"]] == [soon]
    assert [d["id"] for d in n["missed"]] == [gone]
    api.patch(f"{API}/drafts/{gone}", json={"status": "published"})  # Posted clears it
    assert api.get(f"{API}/me/notifications").json()["missed"] == []


def test_the_bell_asks_about_a_missed_post_for_two_weeks_only(api):
    now = datetime.now(UTC)
    recent = approved_at(api, now - timedelta(days=13))
    approved_at(api, now - timedelta(days=15))  # still in Drafts and on the calendar
    assert [d["id"] for d in api.get(f"{API}/me/notifications").json()["missed"]] == [recent]


def test_checkin_reminder_shows_from_its_time_until_a_checkin(api):
    user = api.state["user"]
    api.patch(f"{API}/me", json={"timezone": "Africa/Addis_Ababa"})
    r = api.put(
        f"{API}/me/reminders",
        json={"enabled": True, "days": [0, 1, 2, 3, 4, 5, 6], "local_time": "09:00"},
    )
    assert r.status_code == 200 and r.json()["local_time"] == "09:00:00"
    addis = ZoneInfo("Africa/Addis_Ababa")
    today = datetime.now(addis).date()
    morning = datetime.combine(today, time(8, 59), addis)
    later = datetime.combine(today, time(9, 30), addis)
    assert notifications.notifications(user, now=morning).checkin_reminder is False
    assert notifications.notifications(user, now=later).checkin_reminder is True
    api.post(f"{API}/checkins", json={"text": "done", "day": today.isoformat()})
    assert notifications.notifications(user, now=later).checkin_reminder is False


def test_reminder_days_are_checked(api):
    bad = api.put(f"{API}/me/reminders", json={"enabled": True, "days": [7], "local_time": "9:00"})
    assert bad.status_code == 422
    assert api.get(f"{API}/me/reminders").json() == {
        "enabled": False,
        "days": [0, 1, 2, 3, 4],
        "local_time": "18:00:00",
    }


# Delete forever, and learning from what was published


def test_only_a_discarded_draft_can_be_deleted_forever(api, ai):
    upload(api)
    d = api.post(f"{API}/drafts/generate", json={"platform": "telegram", "topic": "x"}).json()
    assert api.delete(f"{API}/drafts/{d['id']}").status_code == 409
    api.patch(f"{API}/drafts/{d['id']}", json={"status": "discarded"})
    assert api.delete(f"{API}/drafts/{d['id']}").status_code == 204
    assert api.get(f"{API}/drafts/{d['id']}").status_code == 404


def test_a_posted_draft_you_edited_joins_your_own_posts(api, ai):
    upload(api)
    d = api.post(f"{API}/drafts/generate", json={"platform": "telegram", "topic": "x"}).json()
    api.patch(f"{API}/drafts/{d['id']}", json={"text": "My own words now."})
    api.patch(f"{API}/drafts/{d['id']}", json={"status": "approved"})
    api.patch(f"{API}/drafts/{d['id']}", json={"status": "published"})
    with user_session(api.state["user"]) as s:
        post = s.scalars(select(SourcePost).where(SourcePost.origin == "voxlace")).one()
        assert (post.text, post.platform, post.embedding) == ("My own words now.", "telegram", None)
    posts = api.get(f"{API}/posts?platform=telegram").json()["items"]
    assert [p["origin"] for p in posts if p["text"] == "My own words now."] == ["voxlace"]


def test_ai_text_posted_untouched_is_never_learned(api, ai):
    """Voxlace would end up copying itself instead of the person (FR-63, ADR 0005)."""
    upload(api)
    d = api.post(f"{API}/drafts/generate", json={"platform": "telegram", "topic": "x"}).json()
    api.patch(f"{API}/drafts/{d['id']}", json={"status": "approved"})
    api.patch(f"{API}/drafts/{d['id']}", json={"status": "published"})
    with user_session(api.state["user"]) as s:
        assert s.scalars(select(SourcePost).where(SourcePost.origin == "voxlace")).all() == []


# The embedding retry (NFR-14)


def test_the_retry_finds_waiting_users_and_finishes_their_posts(api, owner_engine):
    user = api.state["user"]
    api.state["ai"] = ScriptedAI()
    upload(api)
    with owner_engine.begin() as conn:  # as if the model had been down during the import
        conn.execute(
            text(WAITING),
            {"u": user},
        )
    assert user in users_waiting()
    embed_in_background(user, ai=FakeAI())
    assert user not in users_waiting()


def test_a_second_retry_for_the_same_user_waits_its_turn(api, owner_engine):
    """While one process holds the user's lock, another doesn't embed them too."""
    user = api.state["user"]
    upload(api)
    with owner_engine.begin() as conn:
        conn.execute(
            text(WAITING),
            {"u": user},
        )
    with owner_engine.connect() as holder:
        holder.execute(text("SELECT pg_advisory_lock(hashtext(:k))"), {"k": f"embed:{user}"})
        embed_in_background(user, ai=FakeAI())
        assert user in users_waiting()  # skipped: someone else is on it
        holder.execute(text("SELECT pg_advisory_unlock(hashtext(:k))"), {"k": f"embed:{user}"})
    embed_in_background(user, ai=FakeAI())
    assert user not in users_waiting()


# Ask instead of guessing (FR-59)


def test_a_thin_checkin_gets_one_question_and_no_drafts(api, ai):
    t = start(api, "Today I shipped")
    r = api.post(f"{API}/threads/{t['id']}/generate", json={"platforms": ["x", "linkedin"]})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["drafts"] == [] and body["question"]["kind"] == "shipped"
    assert "What did you ship" in body["question"]["text"]


def test_an_answer_joins_the_checkin_and_the_drafts_are_written(api, ai):
    t = start(api, "Today I shipped")
    asked = api.post(f"{API}/threads/{t['id']}/generate", json={"platforms": ["x"]}).json()
    r = api.post(
        f"{API}/threads/{t['id']}/generate",
        json={"platforms": ["x"], "answer": "The login page for teachers"},
    )
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["question"] is None and len(body["drafts"]) == 1
    assert body["checkin_text"] == "Today I shipped\nThe login page for teachers"
    talk = [(m["role"], m["text"]) for m in body["messages"] if not m["card"]]
    assert talk == [
        ("user", "Today I shipped"),
        ("assistant", asked["question"]["text"]),
        ("user", "The login page for teachers"),
    ]


def test_write_from_my_profile_anyway_skips_the_question(api, ai):
    t = start(api, "Today I shipped")
    r = api.post(f"{API}/threads/{t['id']}/generate", json={"platforms": ["x"], "anyway": True})
    assert r.status_code == 201, r.text
    assert r.json()["question"] is None and len(r.json()["drafts"]) == 1


def test_a_chat_with_drafts_is_never_asked_again(api, ai):
    t = start(api, "Today I shipped")
    generate_anyway = {"platforms": ["x"], "anyway": True}
    api.post(f"{API}/threads/{t['id']}/generate", json=generate_anyway)
    body = generate(api, t["id"], ["linkedin"])
    assert body["question"] is None and len(body["drafts"]) == 2


def test_github_recent_days_is_empty_without_github(api):
    r = api.get(f"{API}/github/recent")
    assert r.status_code == 200 and r.json() == {"days": []}


def test_the_0026_migration_excludes_untouched_posts_and_adds_edited_ones(api, ai, owner_engine):
    """Past posts (FR-63): what was learned from untouched AI text is excluded (not deleted);
    an edited, posted draft that never joined the person's posts is added."""
    import importlib.util
    from pathlib import Path

    path = Path(__file__).parents[2] / "migrations/versions/0026_learn_only_from_edits.py"
    spec = importlib.util.spec_from_file_location("m0026", path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)

    upload(api)
    user = api.state["user"]
    gen = lambda: api.post(f"{API}/drafts/generate", json={"platform": "telegram", "topic": "x"})  # noqa: E731
    untouched, edited = gen().json(), gen().json()
    api.patch(f"{API}/drafts/{edited['id']}", json={"text": "Edited by me."})
    for d in (untouched, edited):
        api.patch(f"{API}/drafts/{d['id']}", json={"status": "approved"})
        api.patch(f"{API}/drafts/{d['id']}", json={"status": "published"})
    with owner_engine.begin() as c:
        # Before FR-63 every posted draft was learned; and say the edited one never was.
        c.execute(
            text(
                "INSERT INTO source_posts (user_id, platform, origin, external_id, text, posted_at)"
                " VALUES (:u, 'telegram', 'voxlace', :e, 'AI words', now())"
            ),
            {"u": user, "e": f"voxlace:{untouched['id']}"},
        )
        c.execute(
            text("DELETE FROM source_posts WHERE external_id = :e"),
            {"e": f"voxlace:{edited['id']}"},
        )
        c.execute(text(m.EXCLUDE_UNEDITED))
        c.execute(text(m.ADD_EDITED))
    with user_session(user) as s:
        rows = {
            p.external_id: (p.text, p.excluded)
            for p in s.scalars(select(SourcePost).where(SourcePost.origin == "voxlace"))
        }
    assert rows == {
        f"voxlace:{untouched['id']}": ("AI words", True),
        f"voxlace:{edited['id']}": ("Edited by me.", False),
    }


def _migration(name: str):
    import importlib.util
    from pathlib import Path

    path = Path(__file__).parents[2] / f"migrations/versions/{name}.py"
    spec = importlib.util.spec_from_file_location(name, path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m


def test_the_0033_migration_gives_old_drafts_their_first_card_and_a_short_title(
    api, ai, owner_engine
):
    """FR-46: a draft from before threads (0007 gave it a thread with its own id, a title cut
    at 80 and no card for v1) gets its v1 card and the app's 60-character title. A chat the
    user renamed keeps its name, and running it twice adds nothing."""
    m = _migration("0033_db_followups")
    upload(api)
    long_topic = "Shipped the scheduler that keeps two posts apart on every platform " * 2
    gen = lambda: api.post(  # noqa: E731
        f"{API}/drafts/generate", json={"platform": "telegram", "topic": long_topic}
    ).json()
    old, renamed = gen(), gen()
    with owner_engine.begin() as c:
        for d, title in ((old, None), (renamed, "My own long name " * 4)):
            # As 0007 left it: the thread borrows the draft's id, the title is cut at 80.
            c.execute(
                text(
                    "INSERT INTO threads (id, user_id, title) SELECT id, user_id, "
                    "coalesce(:t, left(split_part(topic, E'\\n', 1), 80)) "
                    "FROM drafts WHERE id = :d"
                ),
                {"d": d["id"], "t": title},
            )
            c.execute(text("UPDATE drafts SET thread_id = id WHERE id = :d"), {"d": d["id"]})
            c.execute(text("DELETE FROM draft_messages WHERE draft_id = :d"), {"d": d["id"]})
        for _ in range(2):
            c.execute(text(m.FIRST_CARDS))
            c.execute(text(m.SHORT_TITLES))
        cards = c.execute(
            text(
                "SELECT m.draft_id, m.role, m.text, m.draft_version_id = ("
                "  SELECT id FROM draft_versions v WHERE v.draft_id = m.draft_id"
                "  ORDER BY created_at, id LIMIT 1) AS first "
                "FROM draft_messages m WHERE m.draft_id IN (:a, :b)"
            ),
            {"a": old["id"], "b": renamed["id"]},
        ).all()
        titles = dict(
            c.execute(
                text("SELECT id::text, title FROM threads WHERE id IN (:a, :b)"),
                {"a": old["id"], "b": renamed["id"]},
            ).all()
        )
    assert sorted(cards) == sorted(
        [(uuid.UUID(d["id"]), "assistant", "", True) for d in (old, renamed)]
    )
    assert titles[old["id"]] == long_topic[:59].rstrip() + "…"
    assert len(titles[old["id"]]) == 60
    assert titles[renamed["id"]] == "My own long name " * 4
    detail = api.get(f"{API}/threads/{old['id']}").json()
    assert [m["card"]["number"] for m in detail["messages"] if m.get("card")] == [1]


def test_the_0033_migration_pins_the_embedding_lookup_to_the_real_table(owner_engine):
    """NFR-14: the SECURITY DEFINER function names its schema, so a temporary table called
    source_posts can't stand in for the real one."""
    with owner_engine.connect() as c:
        config, body = c.execute(
            text(
                "SELECT proconfig, prosrc FROM pg_proc "
                "WHERE proname = 'users_waiting_for_embeddings'"
            )
        ).one()
    assert config == ["search_path=pg_catalog, public, pg_temp"]
    assert "public.source_posts" in body
