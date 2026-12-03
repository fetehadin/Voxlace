"""The weekly plan (FR-54): how many posts a week the user means to make on each platform,
and how many they have marked Posted this week (Monday to Sunday on their own clock).

The target is a standing number: set once, it applies every week until changed. It lives in
`platform_settings.posts_per_week` (null = no plan for that platform).
"""

import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.dialects.postgresql import insert

from app.core.db import user_session
from app.models import Draft, PlatformSettings
from app.models.base import PLATFORMS
from app.services.clock import local_today, user_zone

MAX_TARGET = 21  # three a day is plenty; more is a typo


@dataclass(frozen=True)
class PlatformPlan:
    platform: str
    target: int | None
    posted: int


@dataclass(frozen=True)
class WeekPlan:
    week_start: date
    platforms: list[PlatformPlan]


def week_plan(user_id: uuid.UUID, now: datetime | None = None) -> WeekPlan:
    with user_session(user_id) as s:
        monday = local_today(s, user_id, now)
        monday -= timedelta(days=monday.weekday())
        tz = user_zone(s, user_id)
        start = datetime.combine(monday, time(), tz).astimezone(UTC)
        end = datetime.combine(monday + timedelta(days=7), time(), tz).astimezone(UTC)
        targets = dict(
            s.execute(
                select(PlatformSettings.platform, PlatformSettings.posts_per_week).where(
                    PlatformSettings.user_id == user_id
                )
            ).all()
        )
        posted = dict(
            s.execute(
                select(Draft.platform, func.count())
                .where(
                    Draft.user_id == user_id,
                    Draft.status == "published",
                    Draft.published_at >= start,
                    Draft.published_at < end,
                )
                .group_by(Draft.platform)
            ).all()
        )
    return WeekPlan(monday, [PlatformPlan(p, targets.get(p), posted.get(p, 0)) for p in PLATFORMS])


def set_target(user_id: uuid.UUID, platform: str, target: int | None) -> None:
    """None (or 0) clears the plan for that platform."""
    value = target or None
    with user_session(user_id) as s:
        s.execute(
            insert(PlatformSettings)
            .values(user_id=user_id, platform=platform, posts_per_week=value)
            .on_conflict_do_update(
                index_elements=["user_id", "platform"], set_={"posts_per_week": value}
            )
        )
