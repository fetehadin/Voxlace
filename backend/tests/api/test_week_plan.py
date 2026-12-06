"""The weekly plan (FR-54): a standing target per platform and this week's Posted count."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import update

from app.core.db import user_session
from app.models import Draft
from app.services import week_plan
from tests.api.test_scheduling import new_draft, setup_user

API = "/api/v1"


def post(api, platform="telegram") -> str:
    d = new_draft(api, platform)
    api.patch(f"{API}/drafts/{d}", json={"status": "approved"})
    assert api.patch(f"{API}/drafts/{d}", json={"status": "published"}).status_code == 200
    return d


def by_platform(body: dict) -> dict:
    return {p["platform"]: (p["target"], p["posted"]) for p in body["platforms"]}


def test_no_plan_until_set_and_posted_counts_this_week(api):
    setup_user(api)
    body = api.get(f"{API}/me/week-plan").json()
    assert by_platform(body) == {"telegram": (None, 0), "x": (None, 0), "linkedin": (None, 0)}
    post(api)
    r = api.put(f"{API}/me/week-plan", json={"platform": "telegram", "target": 3})
    assert r.status_code == 200, r.text
    assert by_platform(r.json())["telegram"] == (3, 1)
    assert datetime.fromisoformat(r.json()["week_start"]).weekday() == 0  # a Monday


def test_a_target_stays_until_cleared(api):
    api.put(f"{API}/me/week-plan", json={"platform": "x", "target": 2})
    assert by_platform(api.get(f"{API}/me/week-plan").json())["x"] == (2, 0)
    for clear in (None, 0):
        api.put(f"{API}/me/week-plan", json={"platform": "x", "target": 5})
        r = api.put(f"{API}/me/week-plan", json={"platform": "x", "target": clear})
        assert by_platform(r.json())["x"] == (None, 0)


def test_bad_targets_are_refused(api):
    url = f"{API}/me/week-plan"
    assert api.put(url, json={"platform": "x", "target": 10000}).status_code == 422
    assert api.put(url, json={"platform": "x", "target": -1}).status_code == 422
    assert api.put(url, json={"platform": "myspace", "target": 1}).status_code == 422


def test_last_weeks_posts_dont_count_on_the_users_clock(api):
    setup_user(api)  # Addis Ababa, UTC+3
    user = api.state["user"]
    old, new = post(api), post(api)
    plan = week_plan.week_plan(user)
    monday_local = datetime.combine(plan.week_start, datetime.min.time())
    # 01:00 Monday in Addis is still Sunday 22:00 UTC: that one belongs to this week; one
    # minute before Addis midnight is last week.
    with user_session(user) as s:
        for d, at in (
            (old, monday_local - timedelta(hours=3, minutes=1)),
            (new, monday_local - timedelta(hours=2)),
        ):
            s.execute(
                update(Draft).where(Draft.id == d).values(published_at=at.replace(tzinfo=UTC))
            )
    assert by_platform(api.get(f"{API}/me/week-plan").json())["telegram"] == (None, 1)


def test_another_users_plan_and_posts_are_not_seen(api, make_user):
    setup_user(api)
    post(api)
    api.put(f"{API}/me/week-plan", json={"platform": "telegram", "target": 4})
    api.state["user"] = make_user()
    body = api.get(f"{API}/me/week-plan").json()
    assert by_platform(body)["telegram"] == (None, 0)
