"""Audience settings, best hours and approve-with-a-day (FR-16, FR-33, FR-45), over the API."""

from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from app.services import scheduling
from tests.api.test_api import upload, x_archive
from tests.db.test_drafting import add_post

API = "/api/v1"
ADDIS = ZoneInfo("Africa/Addis_Ababa")


def in_three_days() -> date:
    return datetime.now(ADDIS).date() + timedelta(days=3)


def new_draft(api, platform="telegram") -> str:
    r = api.post(f"{API}/drafts/generate", json={"platform": platform, "topic": "shipped"})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def setup_user(api):
    api.patch(f"{API}/me", json={"timezone": "Africa/Addis_Ababa"})
    upload(api)


def test_channel_is_saved_and_old_audience_fields_are_gone(api):
    r = api.put(
        f"{API}/platforms/telegram/settings",
        json={"channel": "https://t.me/fetescript", "audience_places": [], "goal": "x"},
    )
    assert r.status_code == 200, r.text  # unknown fields from an old page are ignored
    body = api.get(f"{API}/platforms/telegram").json()
    assert body["channel"] == "fetescript"
    assert not {"audience_places", "audience_profession", "goal", "posts_per_week"} & body.keys()


def test_bad_settings_are_refused_with_a_reason(api):
    url = f"{API}/platforms/telegram/settings"
    assert api.put(url, json={"channel": "no spaces!"}).json()["error"]["code"] == "invalid_channel"
    assert api.put(f"{API}/platforms/x/settings", json={"channel": "abcde"}).status_code == 400
    assert api.put(url, json={"x_premium": True}).status_code == 400
    assert api.put(url, json={"regions": ["atlantis"]}).status_code == 422
    assert api.put(url, json={"timing_mode": "sometimes"}).status_code == 422


def test_channel_links_and_names_are_read_the_way_telegram_allows(api):
    url = f"{API}/platforms/telegram/settings"
    links = (
        "t.me/fetescript",
        "http://t.me/fetescript/",
        "https://telegram.me/fetescript",
        "https://t.me/s/fetescript",
        "https://t.me/fetescript?start=1",
    )
    for given in links:
        r = api.put(url, json={"channel": given})
        assert r.status_code == 200, (given, r.text)
        assert r.json()["channel"] == "fetescript"
    # Public names are 5–32 characters: 4 is too short, 32 fits, 33 is too long.
    assert api.put(url, json={"channel": "abcd"}).json()["error"]["code"] == "invalid_channel"
    assert api.put(url, json={"channel": "a" * 32}).status_code == 200
    assert api.put(url, json={"channel": "a" * 33}).status_code == 400
    assert api.put(url, json={"channel": "fetescript_"}).status_code == 400  # can't end in _


def test_best_hours_today_leave_out_hours_that_have_passed(api):
    setup_user(api)
    user_a = api.state["user"]
    day = in_three_days()
    # Pretend it's 15:00 on that day in Addis Ababa: only hours from 16:00 can still be used.
    now = datetime.combine(day, datetime.min.time(), ADDIS).replace(hour=15)
    (today,) = scheduling.best_hours(user_a, "telegram", day, 1, now=now).days
    assert today.best and all(h >= 16 for h in today.best)
    assert len(today.scores) == 24  # the scores still cover the whole day
    (tomorrow,) = scheduling.best_hours(
        user_a, "telegram", day + timedelta(days=1), 1, now=now
    ).days
    assert len(tomorrow.best) == 3
    (past,) = scheduling.best_hours(user_a, "telegram", day - timedelta(days=1), 1, now=now).days
    assert past.best == []


def test_best_hours_follow_the_timing_and_stay_inside_the_posting_window(api):
    setup_user(api)
    day = in_three_days()
    url = f"{API}/platforms/linkedin/best-hours?start={day}&days=2"
    api.put(f"{API}/platforms/linkedin/settings", json={"timing_mode": "local"})
    home = api.get(url).json()
    assert (home["timezone"], home["source"], home["timing"], home["timing_auto"]) == (
        "Africa/Addis_Ababa",
        "studies",
        "local",
        False,
    )
    first = home["days"][0]
    assert len(home["days"]) == 2
    assert len(first["scores"]) == 24 and max(first["scores"]) == 1.0
    assert all(8 <= h < 22 for h in first["best"])
    assert first["best"][0] in (15, 16)  # LinkedIn's afternoon plateau, on the user's clock
    # International, only the Americas: Chicago's afternoon is after midnight in Addis, so
    # the best hours inside the window move to the evening.
    api.put(
        f"{API}/platforms/linkedin/settings",
        json={"timing_mode": "international", "regions": ["americas"]},
    )
    away = api.get(url).json()
    assert away["timing"] == "international"
    assert away["days"][0]["best"][0] >= 18
    api.put(f"{API}/profile", json={"post_window_start": "06:00", "post_window_end": "10:00"})
    narrow = api.get(url).json()["days"][0]
    assert all(6 <= h < 10 for h in narrow["best"])


def test_approve_with_a_day_picks_the_best_then_the_next_best_hour(api):
    setup_user(api)
    files = {"file": ("twitter-archive.zip", x_archive())}
    api.post(f"{API}/imports", data={"platform": "x"}, files=files)
    day = in_three_days()
    first, second = new_draft(api, "x"), new_draft(api, "x")
    a = api.post(f"{API}/drafts/{first}/schedule", json={"day": day.isoformat()})
    assert a.status_code == 200, a.text
    a = a.json()
    assert a["draft"]["status"] == "approved" and a["rank"] == 1
    b = api.post(f"{API}/drafts/{second}/schedule", json={"day": day.isoformat()}).json()
    t1 = datetime.fromisoformat(a["scheduled_for"])
    t2 = datetime.fromisoformat(b["scheduled_for"])
    assert b["rank"] == (2 if t2 > t1 else 1)  # its place in the day's order
    assert abs(t2 - t1) >= timedelta(hours=2)
    assert t1.astimezone(ADDIS).date() == t2.astimezone(ADDIS).date() == day
    best = api.get(f"{API}/platforms/x/best-hours?start={day}&days=1").json()["days"][0]["best"]
    assert t1.astimezone(ADDIS).hour == best[0]


def test_the_user_can_pick_the_time_instead(api):
    setup_user(api)
    day = in_three_days()
    chosen = datetime.combine(day, datetime.min.time(), ADDIS).replace(hour=13, minute=30)
    d = new_draft(api)
    r = api.post(
        f"{API}/drafts/{d}/schedule", json={"day": day.isoformat(), "at": chosen.isoformat()}
    ).json()
    assert datetime.fromisoformat(r["scheduled_for"]) == chosen
    assert "reason" not in r  # no reason lines any more (FR-16, 3 Dec 2026)


def test_a_second_linkedin_post_that_day_comes_with_a_warning(api):
    setup_user(api)
    upload(api, name="linkedin/Shares.csv", platform="linkedin")
    day = in_three_days().isoformat()
    first = api.post(f"{API}/drafts/{new_draft(api, 'linkedin')}/schedule", json={"day": day})
    assert first.json()["warning"] is None
    second = api.post(f"{API}/drafts/{new_draft(api, 'linkedin')}/schedule", json={"day": day})
    assert "second post" in second.json()["warning"]


def test_a_day_with_no_time_left_is_refused(api):
    setup_user(api)
    yesterday = (datetime.now(ADDIS).date() - timedelta(days=1)).isoformat()
    r = api.post(f"{API}/drafts/{new_draft(api)}/schedule", json={"day": yesterday})
    assert r.status_code == 400 and r.json()["error"]["code"] == "no_time_left"


def test_an_over_limit_draft_still_cant_be_approved(api):
    setup_user(api)
    d = new_draft(api, "telegram")
    api.patch(f"{API}/drafts/{d}", json={"text": "a" * 5000})
    r = api.post(f"{API}/drafts/{d}/schedule", json={"day": in_three_days().isoformat()})
    assert r.status_code == 409 and r.json()["error"]["code"] == "over_limit"


def test_posting_hours_need_a_start_and_a_different_end(api):
    r = api.put(f"{API}/profile", json={"post_window_start": "09:00", "post_window_end": "09:00"})
    assert r.status_code == 400
    ok = api.put(f"{API}/profile", json={"post_window_start": "20:00", "post_window_end": "02:00"})
    assert ok.json()["post_window_start"] == "20:00:00"


def test_a_discarded_draft_cant_be_put_on_the_calendar(api):
    setup_user(api)
    d = new_draft(api)
    api.patch(f"{API}/drafts/{d}", json={"status": "discarded"})
    r = api.post(f"{API}/drafts/{d}/schedule", json={"day": in_three_days().isoformat()})
    assert r.status_code == 409 and r.json()["error"]["code"] == "discarded"
    assert api.get(f"{API}/drafts/{d}").json()["status"] == "discarded"


def test_a_picked_time_must_be_on_the_picked_day(api):
    setup_user(api)
    day = in_three_days()
    other_day = datetime.combine(day + timedelta(days=1), datetime.min.time(), ADDIS)
    r = api.post(
        f"{API}/drafts/{new_draft(api)}/schedule",
        json={"day": day.isoformat(), "at": other_day.replace(hour=10).isoformat()},
    )
    assert r.status_code == 400 and r.json()["error"]["code"] == "wrong_day"


def test_a_picked_time_outside_the_posting_hours_comes_with_a_warning(api):
    setup_user(api)
    day = in_three_days()
    late = datetime.combine(day, datetime.min.time(), ADDIS).replace(hour=23)
    r = api.post(
        f"{API}/drafts/{new_draft(api)}/schedule",
        json={"day": day.isoformat(), "at": late.isoformat()},
    ).json()
    assert datetime.fromisoformat(r["scheduled_for"]) == late
    assert "outside the hours you post" in r["warning"]


def test_a_post_picked_before_the_others_is_ranked_first(api):
    setup_user(api)
    day = in_three_days()
    api.post(f"{API}/drafts/{new_draft(api)}/schedule", json={"day": day.isoformat()})
    early = datetime.combine(day, datetime.min.time(), ADDIS).replace(hour=8)
    r = api.post(
        f"{API}/drafts/{new_draft(api)}/schedule",
        json={"day": day.isoformat(), "at": early.isoformat()},
    ).json()
    assert r["rank"] == 1


def test_another_users_draft_cant_be_scheduled(api, make_user):
    setup_user(api)
    d = new_draft(api)
    api.state["user"] = make_user()
    r = api.post(f"{API}/drafts/{d}/schedule", json={"day": in_three_days().isoformat()})
    assert r.status_code == 404


def test_timing_starts_automatic_and_the_users_choice_sticks_until_auto(api):
    setup_user(api)
    url = f"{API}/platforms/x/settings"
    body = api.get(f"{API}/platforms/x").json()
    assert (body["timing"], body["timing_auto"], body["regions"]) == ("international", True, [])
    r = api.put(url, json={"timing_mode": "local"})
    assert (r.json()["timing"], r.json()["timing_auto"]) == ("local", False)
    r = api.put(url, json={"timing_mode": "auto"})
    assert (r.json()["timing"], r.json()["timing_auto"]) == ("international", True)


def test_mostly_amharic_posts_make_telegram_local_by_itself(api):
    setup_user(api)
    user = api.state["user"]
    for i in range(5):
        add_post(user, f"am-{i}", "ዛሬ የቴሌግራም ቦቴን ጨረስኩ፤ አሁን ራሱ ይለጥፋል።", platform="linkedin")
    body = api.get(f"{API}/platforms/linkedin").json()
    assert (body["timing"], body["timing_auto"]) == ("local", True)


def test_region_chips_are_saved_once_in_order_and_unknown_ones_are_refused(api):
    url = f"{API}/platforms/telegram/settings"
    r = api.put(url, json={"regions": ["south_asia", "americas", "south_asia"]})
    assert r.status_code == 200, r.text
    assert r.json()["regions"] == ["americas", "south_asia"]
    assert api.put(url, json={"regions": ["mars"]}).status_code == 422
    assert api.put(url, json={"regions": None}).json()["regions"] == []  # back to worldwide


def test_another_user_doesnt_see_my_timing(api, make_user):
    api.put(f"{API}/platforms/x/settings", json={"timing_mode": "local", "regions": ["americas"]})
    api.state["user"] = make_user()
    body = api.get(f"{API}/platforms/x").json()
    assert (body["timing_auto"], body["regions"]) == (True, [])


def test_who_reads_you_is_saved_trimmed_and_once(api):
    r = api.put(
        f"{API}/profile", json={"audiences": ["developers", " Founders ", "DEVELOPERS", "nurses"]}
    )
    assert r.status_code == 200, r.text
    assert r.json()["audiences"] == ["developers", "Founders", "nurses"]
    assert api.put(f"{API}/profile", json={"audiences": [""]}).status_code == 422
    assert api.put(f"{API}/profile", json={"audiences": ["x"] * 11}).status_code == 422


def test_two_schedules_at_once_never_take_the_same_hour(api, monkeypatch):
    """A double click or two tabs: both requests see the day empty unless the second waits
    for the first to be saved (STATUS follow-up from #47)."""
    import threading
    import time

    from app.services import library

    setup_user(api)
    first, second = new_draft(api), new_draft(api)
    day = in_three_days()
    real_update = library.update

    def slow_update(*a, **k):
        time.sleep(0.3)  # both are now between "read the day" and "save the hour"
        return real_update(*a, **k)

    monkeypatch.setattr(library, "update", slow_update)
    picked = {}

    def run(draft_id):
        picked[draft_id] = scheduling.schedule(api.state["user"], draft_id, day)[1].at

    jobs = [threading.Thread(target=run, args=(d,)) for d in (first, second)]
    for j in jobs:
        j.start()
    for j in jobs:
        j.join()
    a, b = picked[first], picked[second]
    assert abs(a - b) >= timedelta(hours=3)


def test_the_gap_between_posts_comes_from_platform_profiles(owner_engine, make_user):
    """FR-45, rule 8: 2 h on X, 3 h on Telegram, 4 h on LinkedIn, read from the table, so an
    edited profile changes it without a deploy."""
    from sqlalchemy import text

    from app.core.db import user_session

    user = make_user()

    def gaps():
        with user_session(user) as s:
            return {p: scheduling.post_gap(s, p) for p in ("x", "telegram", "linkedin")}

    assert gaps() == {
        "x": timedelta(hours=2),
        "telegram": timedelta(hours=3),
        "linkedin": timedelta(hours=4),
    }
    with owner_engine.begin() as c:
        c.execute(text("UPDATE platform_profiles SET post_gap_minutes = 90 WHERE platform = 'x'"))
    try:
        assert gaps()["x"] == timedelta(minutes=90)
    finally:
        with owner_engine.begin() as c:
            c.execute(
                text("UPDATE platform_profiles SET post_gap_minutes = 120 WHERE platform = 'x'")
            )
