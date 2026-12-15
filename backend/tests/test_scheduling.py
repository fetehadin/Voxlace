"""The best-hours math (FR-16, FR-34, FR-45), without a database. Dates are fixed so time
zone offsets are known: on 4 Nov 2026 Berlin is UTC+1, Addis Ababa UTC+3, New York UTC-5."""

from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from app.services.scheduling import (
    Curves,
    Place,
    audience_curve,
    audience_scores,
    blend,
    curve_kind,
    detect_timing,
    in_window,
    mostly_local_script,
    open_hours,
    own_hourly,
    pick_hour,
    places_for,
)

ADDIS = ZoneInfo("Africa/Addis_Ababa")
WED = date(2026, 11, 4)


def peak_at(hour: int) -> list[float]:
    """A curve that is 1.0 at `hour` local and falls off by 0.1 an hour either side."""
    return [max(0.0, 1 - 0.1 * min(abs(h - hour), 24 - abs(h - hour))) for h in range(24)]


def curves(hour: int = 9, audience=None) -> Curves:
    return Curves({d: peak_at(hour) for d in range(7)}, audience, "test")


def best(scores: list[float]) -> int:
    return max(range(24), key=lambda h: scores[h])


def test_an_audience_in_the_users_zone_peaks_at_the_curves_hour():
    scores = audience_scores(WED, ADDIS, [Place("Africa/Addis_Ababa", 1)], curves(9))
    assert best(scores) == 9 and scores[9] == 1.0


def test_an_audience_elsewhere_is_scored_on_its_own_clock():
    # Berlin's 09:00 is 11:00 in Addis, so that is the user's best hour.
    scores = audience_scores(WED, ADDIS, [Place("Europe/Berlin", 1)], curves(9))
    assert best(scores) == 11


def test_places_count_by_their_share():
    places = [Place("Africa/Addis_Ababa", 70), Place("America/New_York", 30)]
    assert best(audience_scores(WED, ADDIS, places, curves(9))) == 9
    flipped = [Place("Africa/Addis_Ababa", 30), Place("America/New_York", 70)]
    assert best(audience_scores(WED, ADDIS, flipped, curves(9))) == 17  # New York's 09:00


def test_the_audience_shape_reshapes_the_platform_curve():
    evenings = [1.0 if h >= 19 else 0.2 for h in range(24)]
    scores = audience_scores(WED, ADDIS, [Place("Africa/Addis_Ababa", 1)], curves(18, evenings))
    assert best(scores) == 19  # the platform peaks at 18, but this audience is free from 19


def test_a_daylight_saving_day_still_has_24_scores():
    berlin = ZoneInfo("Europe/Berlin")
    scores = audience_scores(date(2026, 3, 29), berlin, [Place("Europe/Berlin", 1)], curves(9))
    assert len(scores) == 24 and max(scores) == 1.0


def test_own_posts_pull_the_best_hour_toward_what_works_for_the_user():
    prior = audience_scores(WED, ADDIS, [Place("Africa/Addis_Ababa", 1)], curves(9))
    at_20 = datetime(2026, 10, 1, 17, tzinfo=UTC)  # 20:00 in Addis
    at_9 = datetime(2026, 10, 1, 6, tzinfo=UTC)  # 09:00 in Addis
    many = [(at_20, 200)] * 40 + [(at_9, 2)] * 20
    own, counts = own_hourly(many, ADDIS)
    assert best(blend(prior, own, counts)) == 20
    few_own, few_counts = own_hourly([(at_20, 200)], ADDIS)
    assert best(blend(prior, few_own, few_counts)) == 9  # one post doesn't outvote the studies


def test_a_window_can_cross_midnight():
    assert in_window(23, time(20), time(2)) and in_window(1, time(20), time(2))
    assert not in_window(12, time(20), time(2))
    assert in_window(8, time(8), time(22)) and not in_window(22, time(8), time(22))


def pick(scores, taken=(), window=(time(8), time(22)), now=None, gap=timedelta(hours=2)):
    now = now or datetime(2026, 11, 1, tzinfo=UTC)
    return pick_hour(WED, scores, ADDIS, window, list(taken), gap, now)


def test_first_post_gets_the_best_hour_and_the_second_the_next_best_far_enough_away():
    scores = peak_at(9)
    first, crowded = pick(scores)
    assert (first.hour, crowded) == (9, False)
    second, _ = pick(scores, taken=[first])
    assert second.hour in (7, 11) and abs(second.hour - 9) >= 2
    assert second.hour == 11  # 07:00 is before the posting window opens at 08:00


def test_hours_outside_the_window_or_already_past_are_never_picked():
    scores = peak_at(6)
    assert pick(scores)[0].hour == 8  # 06:00 is before the window
    now = datetime.combine(WED, time(10), ADDIS).astimezone(UTC)
    assert pick(peak_at(9), now=now)[0].hour == 11  # 09:00 and 10:00 are gone (15 min lead)


def test_a_full_day_gives_up_the_gap_and_says_so():
    taken = [datetime.combine(WED, time(h), ADDIS) for h in range(8, 22, 2)]
    t, crowded = pick(peak_at(9), taken=taken, gap=timedelta(hours=3))
    assert crowded and t.hour == 9


def test_nothing_left_today_returns_none():
    late = datetime.combine(WED, time(23), ADDIS).astimezone(UTC)
    assert pick(peak_at(9), now=late) is None


AMHARIC = "ዛሬ የቴሌግራም ቦቴን ጨረስኩ፤ አሁን ራሱ ይለጥፋል።"
ENGLISH = "Shipped the Telegram bot today; it posts by itself now."
REGIONS = [
    ("America/Chicago", 24.0, "americas"),
    ("Europe/Paris", 14.4, "europe_west_africa"),
    ("Asia/Kolkata", 6.6, "south_asia"),
]


def test_amharic_and_other_non_latin_posts_count_as_a_local_script():
    assert mostly_local_script(AMHARIC)
    assert mostly_local_script("Сегодня закончил бота")  # Cyrillic
    assert not mostly_local_script(ENGLISH)
    assert not mostly_local_script("Café résumé naïve")  # Latin with accents is still Latin
    assert not mostly_local_script("ዛሬ shipped the new dark mode and fixed colors")  # mostly Latin
    assert not mostly_local_script("🚀 2026")


def test_mostly_amharic_posts_are_timed_locally_and_english_ones_internationally():
    assert detect_timing([AMHARIC] * 3 + [ENGLISH] * 2, []) == "local"  # 60%
    assert detect_timing([AMHARIC] * 2 + [ENGLISH] * 3, []) == "international"


def test_with_too_few_imports_recent_drafts_decide_and_with_neither_it_is_international():
    assert detect_timing([ENGLISH], [AMHARIC] * 5) == "local"
    assert detect_timing([AMHARIC] * 4, [AMHARIC] * 4) == "international"
    assert detect_timing([], []) == "international"


def test_local_timing_uses_the_users_own_zone():
    assert places_for("local", REGIONS, [], "Africa/Addis_Ababa") == [
        Place("Africa/Addis_Ababa", 1.0)
    ]


def test_international_uses_every_region_or_only_the_chosen_chips_at_their_real_shares():
    every = places_for("international", REGIONS, [], "Africa/Addis_Ababa")
    assert [p.timezone for p in every] == ["America/Chicago", "Europe/Paris", "Asia/Kolkata"]
    chosen = places_for("international", REGIONS, ["americas", "south_asia"], "Africa/Addis_Ababa")
    assert chosen == [Place("America/Chicago", 24.0), Place("Asia/Kolkata", 6.6)]  # not 50/50


def test_a_chip_with_no_region_on_this_platform_falls_back_to_the_users_zone():
    assert places_for("international", REGIONS, ["east_asia_oceania"], "Africa/Addis_Ababa") == [
        Place("Africa/Addis_Ababa", 1.0)
    ]


def test_audience_chips_and_their_own_words_map_to_a_curve():
    assert curve_kind("developers") == "developers"
    assert curve_kind("Founders") == "business"
    assert curve_kind("designers") == "creatives"
    assert curve_kind("Backend engineers") == "developers"  # their own words, by keyword
    assert curve_kind("nurses") == "general"


def test_several_audiences_are_averaged_and_a_general_one_softens_the_curve():
    curves = {"developers": [0.5] * 24, "students": [1.0] * 12 + [0.5] * 12}
    assert audience_curve([], curves) is None
    assert audience_curve(["teachers"], curves) is None  # general: no reshaping
    assert audience_curve(["developers", "Software engineers"], curves) == [0.5] * 24  # once
    mixed = audience_curve(["developers", "students"], curves)
    assert mixed[0] == 0.75 and mixed[23] == 0.5
    assert audience_curve(["developers", "teachers"], curves) == [0.75] * 24


def test_an_hour_the_clock_skips_is_never_picked():
    # 29 Mar 2026: Berlin jumps from 02:00 to 03:00, so 02:00 doesn't exist that night.
    berlin = ZoneInfo("Europe/Berlin")
    scores = [0.0] * 24
    scores[2] = 1.0
    scores[3] = 0.5
    picked = pick_hour(
        date(2026, 3, 29), scores, berlin, (time(0), time(23)), [], timedelta(hours=2),
        datetime(2026, 3, 1, tzinfo=UTC),
    )  # fmt: skip
    assert picked is not None and picked[0].hour == 3


def test_a_window_over_midnight_is_that_days_evening_not_the_night_before():
    """Posting 20:00–01:00 and asking for Wednesday: Wednesday evening, never Wednesday 00:00,
    which is really Tuesday night (STATUS follow-up from #47)."""
    early = datetime.combine(WED, time(0), ADDIS).astimezone(UTC) - timedelta(days=1)
    hours = open_hours(WED, ADDIS, (time(20), time(1)), early)
    assert [t.hour for t in hours] == [20, 21, 22, 23]
    assert all(t.date() == WED for t in hours)
