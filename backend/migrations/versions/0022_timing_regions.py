"""International and local timing: regions per platform, new study curves (FR-16)

Revision ID: 0022
Revises: 0021
Create Date: 2026-12-03 12:00:00

From docs/research/best-time-to-post.md (merged in #94):
- `platform_regions`: where each platform's readers live worldwide, by clock. Shared seed
  data like `platform_profiles` (rule 8): no user_id, no RLS. `region_group` is one of the
  five region chips a user may pick to narrow it.
- `posting_curves`: the general rows get 24 values for each weekday from the newer studies,
  and the audience rows become mild ratios to the general audience (1.0 = like everyone).
  Students get no weekday multipliers (decided 24 Nov 2026).
- `platform_settings.timing_mode` (NULL = the app decides, else "international" or "local")
  and `platform_settings.regions` (the chips the user picked; [] = worldwide).
- `profiles.audiences`: who reads them, asked once in About you.

Nothing is dropped or renamed. `audience_places` and `audience_profession` stay but timing no
longer reads them; dropping them is a later step, with the owner's OK.
"""

from collections.abc import Sequence
from datetime import date

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = "0022"
down_revision: str | None = "0021"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

AS_OF = date(2026, 11, 5)  # DataReportal's update for the October 2026 figures

# (platform, region, time zone, share in %, chip group, source)
DR_X = "DataReportal, X ad audience, Oct 2026"
DR_LI = "DataReportal, LinkedIn members, Oct 2026"
TG = "ASSUMPTION from Durov's Jan 2021 sign-up split"
REGIONS = [
    ("x", "North + Central America", "America/Chicago", 24.0, "americas", DR_X),
    ("x", "South America", "America/Sao_Paulo", 8.8, "americas", DR_X),
    ("x", "Europe", "Europe/Paris", 14.4, "europe_west_africa", DR_X),
    ("x", "Middle East + Africa", "Asia/Riyadh", 15.4, "east_africa_middle_east", DR_X),
    ("x", "South + Central Asia", "Asia/Kolkata", 6.6, "south_asia", DR_X),
    ("x", "South-East Asia", "Asia/Jakarta", 11.8, "east_asia_oceania", DR_X),
    ("x", "East Asia + Oceania", "Asia/Tokyo", 18.9, "east_asia_oceania", DR_X),
    ("linkedin", "North + Central America", "America/Chicago", 24.9, "americas", DR_LI),
    ("linkedin", "South America", "America/Sao_Paulo", 12.9, "americas", DR_LI),
    ("linkedin", "Europe", "Europe/Paris", 18.9, "europe_west_africa", DR_LI),
    ("linkedin", "Middle East", "Asia/Riyadh", 4.8, "east_africa_middle_east", DR_LI),
    ("linkedin", "Africa", "Africa/Johannesburg", 7.5, "east_africa_middle_east", DR_LI),
    ("linkedin", "South + Central Asia", "Asia/Kolkata", 16.7, "south_asia", DR_LI),
    ("linkedin", "South-East Asia", "Asia/Jakarta", 7.3, "east_asia_oceania", DR_LI),
    ("linkedin", "East Asia + Oceania", "Asia/Shanghai", 6.9, "east_asia_oceania", DR_LI),
    ("telegram", "Europe (incl. Russia)", "Europe/Moscow", 17, "europe_west_africa", TG),
    ("telegram", "Europe (west/centre)", "Europe/Paris", 10, "europe_west_africa", TG),
    ("telegram", "South Asia", "Asia/Kolkata", 20, "south_asia", TG),
    ("telegram", "South-East Asia", "Asia/Jakarta", 13, "east_asia_oceania", TG),
    ("telegram", "Other Asia", "Asia/Tashkent", 5, "south_asia", TG),
    ("telegram", "Latin America", "America/Sao_Paulo", 21, "americas", TG),
    ("telegram", "Middle East + N. Africa", "Asia/Riyadh", 8, "east_africa_middle_east", TG),
    ("telegram", "Rest (N. America, Africa)", "America/Chicago", 6, "americas", TG),
]

# General curves: one 24-hour shape (local hours) and seven weekday factors (Monday first).
STUDIES = {
    "x": (
        "Buffer 2026 (8.7M posts) and Sprout Social 2026 (2B engagements), blended",
        [.15, .10, .07, .06, .07, .15, .35, .60, .82, .97, 1.0, .95,
         .93, .92, .90, .85, .78, .70, .55, .45, .40, .35, .28, .20],
        [.92, 1.0, 1.0, .95, .80, .60, .72],
    ),
    "linkedin": (
        "Sprout Social 2026 and Buffer 2026 overlap; Hootsuite for mornings",
        [.05, .03, .03, .03, .05, .10, .22, .40, .60, .72, .85, .95,
         .95, .97, .98, 1.0, 1.0, .92, .75, .62, .50, .38, .25, .12],
        [.85, .95, 1.0, .97, .88, .35, .35],
    ),
    "telegram": (
        "Estimate (vendor studies); your own posts replace it after 50 with reactions",
        [.30, .18, .10, .07, .07, .12, .35, .65, .90, 1.0, .88, .75,
         .78, .75, .65, .62, .65, .78, .92, 1.0, .98, .88, .65, .45],
        [.95, 1.0, 1.0, 1.0, .95, .85, .85],
    ),
}  # fmt: skip

# Ratios to the general audience at each local hour (max 1.0), deliberately mild.
AUDIENCES = {
    "developers": [.9, .9, .9, .9, .8, .7, .7, .75, .8, .85, .9, .95,
                   .9, .95, 1.0, 1.0, 1.0, .95, .9, .9, .9, .9, .9, .9],
    "business":   [.8, .8, .8, .8, .85, .9, .95, 1.0, 1.0, 1.0, 1.0, 1.0,
                   1.0, .95, .9, .85, .8, .75, .7, .65, .6, .6, .65, .7],
    "students":   [1.0, 1.0, .9, .8, .7, .6, .6, .6, .6, .6, .6, .65,
                   .7, .65, .65, .7, .8, .9, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
    "creatives":  [1.0, .9, .9, .9, .8, .7, .7, .7, .75, .8, .85, .9,
                   .9, .9, .9, .9, .9, .95, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0],
}  # fmt: skip
AUDIENCE_SOURCE = "Ratio to the general audience, derived from Sprout Social 2026 by industry"


def day_curve(platform: str, weekday: int) -> list[float]:
    """The shape times the weekday's factor. X's Sunday leans to the afternoon (Sprout):
    06–11 × 0.8 and 14–17 × 1.1, then scaled so the day still peaks at its factor."""
    _, shape, factors = STUDIES[platform]
    hours = list(shape)
    if platform == "x" and weekday == 6:
        hours = [
            h * (0.8 if 6 <= i <= 11 else 1.1 if 14 <= i <= 17 else 1.0)
            for i, h in enumerate(hours)
        ]
    peak = max(hours)
    return [round(h / peak * factors[weekday], 3) for h in hours]


def upgrade() -> None:
    regions = op.create_table(
        "platform_regions",
        sa.Column("id", sa.Integer(), sa.Identity(), nullable=False),
        sa.Column("platform", sa.String(length=16), nullable=False),
        sa.Column("region", sa.String(length=64), nullable=False),
        sa.Column("timezone", sa.String(length=64), nullable=False),
        sa.Column("share", sa.Float(), nullable=False),  # percent of the platform's readers
        sa.Column("region_group", sa.String(length=32), nullable=False),  # a region chip
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("as_of", sa.Date(), nullable=False),
        sa.CheckConstraint("share > 0", name=op.f("ck_platform_regions_positive_share")),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_platform_regions")),
        sa.UniqueConstraint("platform", "region", name=op.f("uq_platform_regions_key")),
    )
    op.bulk_insert(
        regions,
        [
            {
                "platform": p,
                "region": r,
                "timezone": tz,
                "share": share,
                "region_group": group,
                "source": source,
                "as_of": AS_OF,
            }
            for p, r, tz, share, group, source in REGIONS
        ],
    )

    curves = sa.table(
        "posting_curves",
        sa.column("platform", sa.String),
        sa.column("audience", sa.String),
        sa.column("weekday", sa.SmallInteger),
        sa.column("hours", postgresql.ARRAY(sa.Float)),
        sa.column("source", sa.Text),
        sa.column("updated_at", sa.DateTime(timezone=True)),
    )
    for platform, (source, _, _) in STUDIES.items():
        for weekday in range(7):
            op.execute(
                curves.update()
                .where(
                    (curves.c.platform == platform)
                    & (curves.c.audience == "general")
                    & (curves.c.weekday == weekday)
                )
                .values(hours=day_curve(platform, weekday), source=source, updated_at=sa.func.now())
            )
    for audience, hours in AUDIENCES.items():
        op.execute(
            curves.update()
            .where((curves.c.platform == "any") & (curves.c.audience == audience))
            .values(hours=hours, source=AUDIENCE_SOURCE, updated_at=sa.func.now())
        )

    op.add_column("platform_settings", sa.Column("timing_mode", sa.String(length=16)))
    op.add_column(
        "platform_settings",
        sa.Column("regions", postgresql.JSONB(), server_default="[]", nullable=False),
    )
    op.add_column(
        "profiles",
        sa.Column("audiences", postgresql.JSONB(), server_default="[]", nullable=False),
    )


def downgrade() -> None:
    op.drop_column("profiles", "audiences")
    op.drop_column("platform_settings", "regions")
    op.drop_column("platform_settings", "timing_mode")
    op.drop_table("platform_regions")
    # The curves keep their new values: the old seed is in 0008 if it is ever needed.
