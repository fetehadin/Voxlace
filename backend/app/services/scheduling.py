"""Best hours to post, and picking the hour when a draft is approved (FR-16, FR-34, FR-45).

Where the audience is (FR-16, 3 Dec 2026), per platform:
- **Local:** where the user lives. The app picks it when most of their posts on that platform
  are in a local script such as Amharic (their imports, else their last 20 drafts).
- **International:** the platform's readers worldwide (`platform_regions`, from studies), or
  only the region chips the user picked, still weighted by the platform's real shares.
The user's own choice of International or Local wins over the app's guess.

How an hour is scored, for one platform and one of the user's days:
1. Each audience place (a time zone with a share) has its own clock. The user's 18:00 is
   21:00 in Dubai and 15:00 in Berlin; we look up how active that platform's readers are at
   that LOCAL hour and weekday (study-based curves, `posting_curves`), reshaped by when the
   user's kind of audience is around (developers, business, students, creatives; several
   kinds are averaged).
2. The places are added up, weighted by share, and scaled so the day's best hour is 1.0.
3. With 50+ of the user's own posts with reactions, their results are blended in per hour,
   shrunk toward the studies where they have few posts (FR-34).

Picking the hour: only hours inside the user's posting window and not already past. The
first post on that platform that day gets the best hour; later ones the best hour that is
far enough from the posts already there. The user can always change it.
"""

import math
import unicodedata
import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select, text

from app.core.db import user_session
from app.models import (
    Draft,
    DraftVersion,
    PlatformProfile,
    PlatformRegion,
    PlatformSettings,
    PostingCurve,
    Profile,
    SourcePost,
)
from app.services import library
from app.services.clock import user_zone, zone
from app.services.drafting import PLATFORM_NAMES, DraftError

OWN_DATA_MIN = 50  # FR-34: the user's own results count once they have this many posts
SHRINK = 4  # posts in an hour's bucket before the user's data and the studies count equally
LEAD = timedelta(minutes=15)  # never suggest a time less than this from now
TIMINGS = ("international", "local")
# The five region chips, by clock rather than continent: Addis and Dubai post at the same
# hours, Addis and Lagos don't. Each platform_regions row belongs to one.
REGION_GROUPS = (
    "americas",
    "europe_west_africa",
    "east_africa_middle_east",
    "south_asia",
    "east_asia_oceania",
)
LOCAL_MIN_POSTS = 5  # fewer posts or drafts than this say nothing about the language
LOCAL_SHARE = 0.5  # at least this share in a local script → local timing
RECENT_DRAFTS = 20
# Who reads them (About you) → the audience curve that shapes the hours. Their own words are
# matched by keyword; anything else is the general audience.
AUDIENCE_CURVES = {
    "developers": "developers",
    "designers": "creatives",
    "founders": "business",
    "marketers": "business",
    "students": "students",
    "teachers": "general",
    "health_workers": "general",
}
KEYWORDS = (
    ("developers", ("dev", "engineer", "program", "coder", "software", "tech", "data")),
    ("students", ("student", "learner", "universit", "school")),
    ("creatives", ("design", "artist", "creat", "writer", "photograph", "music", "film")),
    ("business", ("founder", "business", "market", "sales", "financ", "manager", "invest")),
)


@dataclass(frozen=True)
class Place:
    timezone: str
    share: float  # any positive weight; shares are normalised


@dataclass(frozen=True)
class Curves:
    """Study curves for one platform: weekday → 24 local-hour values, plus the audience's
    24-hour shape (None for a general audience)."""

    by_weekday: dict[int, list[float]]
    audience: list[float] | None
    source: str


@dataclass(frozen=True)
class BestHours:
    days: list["DayScores"]
    source: str  # "studies" or "your_posts" (FR-34)
    timezone: str  # the user's own
    timing: str  # "international" or "local"
    timing_auto: bool  # True while the app decides; False once the user picked one


@dataclass(frozen=True)
class DayScores:
    day: date
    scores: list[float]  # the user's local hours 0–23, best = 1.0
    best: list[int]  # the top hours inside the posting window, best first


@dataclass(frozen=True)
class Pick:
    at: datetime  # UTC
    rank: int  # 1 = the first post on that platform that day
    warning: str | None


# ---- pure scoring ----


def normalised(places: Sequence[Place]) -> list[Place]:
    total = sum(p.share for p in places if p.share > 0)
    return [Place(p.timezone, p.share / total) for p in places if p.share > 0] if total else []


def audience_scores(
    day: date, user_tz: ZoneInfo, places: Sequence[Place], curves: Curves
) -> list[float]:
    """24 values for the user's local hours of `day`, scaled so the best is 1.0."""
    raw = []
    for hour in range(24):
        at = datetime.combine(day, time(hour), user_tz)
        total = 0.0
        for p in normalised(places):
            there = at.astimezone(zone(p.timezone))
            value = curves.by_weekday[there.weekday()][there.hour]
            if curves.audience:
                value *= curves.audience[there.hour]
            total += p.share * value
        raw.append(total)
    peak = max(raw) or 1.0
    return [round(v / peak, 4) for v in raw]


def own_hourly(posts: Sequence[tuple[datetime, int]], user_tz: ZoneInfo) -> tuple[list, list]:
    """The user's own results by their local hour (all days together): the mean of
    log(1 + reactions), smoothed with the neighbouring hours, scaled to 1.0 at the best hour,
    plus how many posts back each hour. log() stops one viral post deciding everything."""
    sums, counts = [0.0] * 24, [0.0] * 24
    for posted_at, reactions in posts:
        h = posted_at.astimezone(user_tz).hour
        for dh, weight in ((-1, 0.5), (0, 1.0), (1, 0.5)):
            sums[(h + dh) % 24] += weight * math.log1p(max(reactions, 0))
            counts[(h + dh) % 24] += weight
    means = [s / c if c else 0.0 for s, c in zip(sums, counts, strict=True)]
    peak = max(means) or 1.0
    return [m / peak for m in means], counts


def blend(prior: list[float], own: list[float], counts: list[float]) -> list[float]:
    """Per hour: (count · yours + SHRINK · study) / (count + SHRINK), then best = 1.0."""
    mixed = [
        (c * o + SHRINK * p) / (c + SHRINK) for p, o, c in zip(prior, own, counts, strict=True)
    ]
    peak = max(mixed) or 1.0
    return [round(v / peak, 4) for v in mixed]


def in_window(hour: int, start: time, end: time) -> bool:
    """Whether an hour starting at hour:00 is inside the window; a window may cross midnight."""
    t = time(hour)
    return start <= t < end if start < end else (t >= start or t < end)


def _exists(t: datetime) -> bool:
    """False for a wall time the clock skips (02:30 on a spring-forward night): it would
    land on the same instant as the next hour."""
    return t.astimezone(UTC).astimezone(t.tzinfo).replace(tzinfo=None) == t.replace(tzinfo=None)


def open_hours(
    day: date, user_tz: ZoneInfo, window: tuple[time, time], now: datetime
) -> list[datetime]:
    """The hours of `day` that can still be used: inside the window, on the clock (not skipped
    by daylight saving) and at least LEAD from now. Aware local datetimes, earliest first.

    A window that crosses midnight (20:00–01:00) is that day's evening: its hours after
    midnight belong to the night before, so on Monday it never picks Monday 00:30, which is
    really Sunday night, a day earlier than asked."""
    start, end = window
    evening_only = end < start
    return [
        t
        for h in range(24)
        if in_window(h, *window)
        and not (evening_only and time(h) < end)
        and _exists(t := datetime.combine(day, time(h), user_tz))
        and t > now + LEAD
    ]


def rank_hours(hours: Sequence[datetime], scores: list[float]) -> list[datetime]:
    """Best score first; on a tie, the earlier hour. One order for best-hours and picking."""
    return sorted(hours, key=lambda t: (-scores[t.hour], t.hour))


def pick_hour(
    day: date,
    scores: list[float],
    user_tz: ZoneInfo,
    window: tuple[time, time],
    taken: Sequence[datetime],
    gap: timedelta,
    now: datetime,
) -> tuple[datetime, bool] | None:
    """The best free hour of `day`, as an aware local datetime, and whether the gap had to be
    given up because the day is full. None when no hour of the window is left."""
    hours = open_hours(day, user_tz, window, now)
    if not hours:
        return None
    by_score = rank_hours(hours, scores)
    for t in by_score:
        if all(abs(t - other) >= gap for other in taken):
            return t, False
    return by_score[0], True


def curve_kind(audience: str) -> str:
    """One answer from About you → an audience curve: a chip, else a keyword, else general."""
    key = audience.strip().lower()
    if key in AUDIENCE_CURVES:
        return AUDIENCE_CURVES[key]
    for kind, words in KEYWORDS:
        if any(w in key for w in words):
            return kind
    return "general"


def audience_curve(audiences: Sequence[str], curves: dict[str, list[float]]) -> list[float] | None:
    """The average of the curves for everyone who reads them; None for a general audience.
    A general reader counts as all 1.0, so 'developers and teachers' is half as sharp."""
    kinds = [curve_kind(a) for a in audiences if a.strip()]
    if not kinds or all(k == "general" for k in kinds):
        return None
    rows = [curves.get(k, [1.0] * 24) for k in dict.fromkeys(kinds)]
    return [round(sum(r[h] for r in rows) / len(rows), 4) for h in range(24)]


def mostly_local_script(text: str) -> bool:
    """More than half of the letters are not Latin: Ethiopic, Arabic, Cyrillic, CJK…"""
    letters = [c for c in text if c.isalpha()]
    if not letters:
        return False
    other = sum(1 for c in letters if not c.isascii() and "LATIN" not in unicodedata.name(c, ""))
    return other / len(letters) > 0.5


def detect_timing(posts: Sequence[str], drafts: Sequence[str]) -> str:
    """FR-16: "local" when at least half of the user's posts on this platform are in a local
    script (their imports; with too few, their recent drafts), else "international"."""
    texts = posts if len(posts) >= LOCAL_MIN_POSTS else drafts
    if len(texts) < LOCAL_MIN_POSTS:
        return "international"
    share = sum(mostly_local_script(t) for t in texts) / len(texts)
    return "local" if share >= LOCAL_SHARE else "international"


def places_for(
    timing: str, regions: Sequence[tuple[str, float, str]], chosen: Sequence[str], user_tz: str
) -> list[Place]:
    """Local: where the user lives. International: the platform's regions
    (timezone, share, group), only the chosen chips' when some are picked."""
    if timing == "local":
        return [Place(user_tz, 1.0)]
    picked = [r for r in regions if not chosen or r[2] in chosen]
    places = [Place(tz, share) for tz, share, _ in picked if share > 0]
    return places or [Place(user_tz, 1.0)]


# ---- reading the user's data ----


@dataclass(frozen=True)
class Context:
    user_tz: ZoneInfo
    timing: str  # "international" or "local"
    places: list[Place]
    curves: Curves
    window: tuple[time, time]
    own: tuple[list[float], list[float]] | None


def post_gap(s, platform: str) -> timedelta:
    """FR-45: the least time between two posts on one platform, from platform_profiles
    (2 h on X, 3 h on Telegram, 4 h on LinkedIn), shared and editable like its other rules."""
    return timedelta(minutes=s.get(PlatformProfile, platform).post_gap_minutes)


def _timing(s, user_id: uuid.UUID, platform: str, settings: PlatformSettings | None) -> str:
    if settings and settings.timing_mode in TIMINGS:
        return settings.timing_mode  # the user's own choice wins, for good
    posts = s.scalars(
        select(SourcePost.text).where(
            SourcePost.user_id == user_id,
            SourcePost.platform == platform,
            SourcePost.excluded.is_(False),
        )
    ).all()
    drafts: list[str] = []
    if len(posts) < LOCAL_MIN_POSTS:
        drafts = list(
            s.scalars(
                select(DraftVersion.text)
                .join(Draft, Draft.id == DraftVersion.draft_id)
                .where(Draft.user_id == user_id, Draft.platform == platform)
                .order_by(DraftVersion.created_at.desc())
                .limit(RECENT_DRAFTS)
            ).all()
        )
    return detect_timing(posts, drafts)


def _context(s, user_id: uuid.UUID, platform: str) -> Context:
    user_tz = user_zone(s, user_id)
    settings = s.get(PlatformSettings, (user_id, platform))
    timing = _timing(s, user_id, platform, settings)
    regions = s.execute(
        select(PlatformRegion.timezone, PlatformRegion.share, PlatformRegion.region_group).where(
            PlatformRegion.platform == platform
        )
    ).all()
    chosen = list(settings.regions or []) if settings else []
    places = places_for(timing, [tuple(r) for r in regions], chosen, user_tz.key)
    rows = s.scalars(
        select(PostingCurve).where(
            (PostingCurve.platform == platform) & (PostingCurve.audience == "general")
            | (PostingCurve.platform == "any")
        )
    ).all()
    by_weekday = {r.weekday: list(r.hours) for r in rows if r.platform == platform}
    kinds = {r.audience: list(r.hours) for r in rows if r.platform == "any"}
    source = next((r.source for r in rows if r.platform == platform), "")
    profile = s.get(Profile, user_id)
    audience = audience_curve(profile.audiences or [] if profile else [], kinds)
    window = (
        (profile.post_window_start, profile.post_window_end) if profile else (time(8), time(22))
    )
    posts = s.execute(
        select(SourcePost.posted_at, SourcePost.likes + SourcePost.reposts).where(
            SourcePost.user_id == user_id,
            SourcePost.platform == platform,
            SourcePost.likes + SourcePost.reposts > 0,
        )
    ).all()
    own = own_hourly(posts, user_tz) if len(posts) >= OWN_DATA_MIN else None
    return Context(user_tz, timing, places, Curves(by_weekday, audience, source), window, own)


def _scores(ctx: Context, day: date) -> list[float]:
    prior = audience_scores(day, ctx.user_tz, ctx.places, ctx.curves)
    return blend(prior, *ctx.own) if ctx.own else prior


def best_hours(
    user_id: uuid.UUID,
    platform: str,
    start: date,
    days: int = 7,
    now: datetime | None = None,
) -> BestHours:
    """Each day's 24 scores and its top hours inside the window that haven't passed, ranked
    the way approving with a day ranks them. Posts already scheduled aren't counted here, so
    approving a second post can pick a later hour to keep the gap."""
    now = now or datetime.now(UTC)
    with user_session(user_id) as s:
        ctx = _context(s, user_id, platform)
        settings = s.get(PlatformSettings, (user_id, platform))
        auto = not (settings and settings.timing_mode in TIMINGS)
    out = []
    for i in range(days):
        day = start + timedelta(days=i)
        scores = _scores(ctx, day)
        ranked = rank_hours(open_hours(day, ctx.user_tz, ctx.window, now), scores)
        out.append(DayScores(day, scores, [t.hour for t in ranked[:3]]))
    source = "your_posts" if ctx.own else "studies"
    return BestHours(out, source, ctx.user_tz.key, ctx.timing, auto)


def schedule(
    user_id: uuid.UUID,
    draft_id: uuid.UUID,
    day: date,
    at: datetime | None = None,
    now: datetime | None = None,
) -> tuple[library.DraftDetail, Pick]:
    """FR-45: approve the draft (if it isn't yet) and put it on `day` at the best free hour,
    or at `at` when the user picked a time. Approval keeps its rules (FR-9)."""
    now = now or datetime.now(UTC)
    current = library.detail(user_id, draft_id)
    if current.draft.status == "discarded":
        raise DraftError("discarded", "Restore this draft before you schedule it.", 409)
    platform = current.draft.platform
    with user_session(user_id) as s:
        # One schedule at a time per user and platform, until this one is saved: two at
        # once (a double click, two tabs) would both see the same free hour and take it.
        s.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:k))"),
            {"k": f"schedule:{user_id}:{platform}"},
        )
        return _schedule(s, user_id, draft_id, current, platform, day, at, now)


def _schedule(
    s,
    user_id: uuid.UUID,
    draft_id: uuid.UUID,
    current: library.DraftDetail,
    platform: str,
    day: date,
    at: datetime | None,
    now: datetime,
) -> tuple[library.DraftDetail, Pick]:
    ctx = _context(s, user_id, platform)
    start = datetime.combine(day, time(0), ctx.user_tz)
    taken = s.scalars(
        select(Draft.scheduled_for).where(
            Draft.user_id == user_id,
            Draft.platform == platform,
            Draft.status.in_(("approved", "published")),
            Draft.id != draft_id,
            Draft.scheduled_for >= start,
            Draft.scheduled_for < start + timedelta(days=1),
        )
    ).all()
    warning = None
    if at is not None:
        when = at
        if at.astimezone(ctx.user_tz).date() != day:
            raise DraftError("wrong_day", f"That time isn't on {day:%a %d %b} in your time zone.")
        start_t, end_t = ctx.window
        if not in_window(at.astimezone(ctx.user_tz).hour, start_t, end_t):
            warning = (
                f"That's outside the hours you post ({start_t:%H:%M}–{end_t:%H:%M}), "
                "so you may not be around to post it."
            )
    else:
        picked = pick_hour(
            day, _scores(ctx, day), ctx.user_tz, ctx.window, taken, post_gap(s, platform), now
        )
        if picked is None:
            start_t, end_t = ctx.window
            raise DraftError(
                "no_time_left",
                f"No time is left on that day between {start_t:%H:%M} and {end_t:%H:%M}, "
                "the hours you post. Pick another day.",
            )
        when, crowded = picked
        if crowded:
            name = PLATFORM_NAMES[platform]
            warning = f"That day already has {len(taken)} {name} posts close together."
    rank = sum(t < when for t in taken) + 1  # its place in the day's order, not a count
    if platform == "linkedin" and taken and warning is None:
        warning = "LinkedIn tends to show a second post on the same day to fewer people."
    changes: dict = {"scheduled_for": when.astimezone(UTC)}
    if current.draft.status != "approved":
        changes["status"] = "approved"
    detail = library.update(user_id, draft_id, changes)
    return detail, Pick(when.astimezone(UTC), rank, warning)


def timing_of(user_id: uuid.UUID, platform: str) -> tuple[str, bool]:
    """FR-16: the platform's timing ("international" or "local") and whether the app chose
    it (True) or the user did (False)."""
    with user_session(user_id) as s:
        settings = s.get(PlatformSettings, (user_id, platform))
        auto = not (settings and settings.timing_mode in TIMINGS)
        return _timing(s, user_id, platform, settings), auto
