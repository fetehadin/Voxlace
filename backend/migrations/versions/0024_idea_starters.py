"""Idea starters (FR-61, ADR 0004)

Revision ID: 0024
Revises: 0023
Create Date: 2026-12-05 12:00:00

Three columns on `profiles`, no new table and no policy change (the row is already the user's):
- `idea_starters`: the 4 built-in starters shown under the box, Quote · Fact · Resource · Tip
  until the user picks others.
- `custom_starters`: up to 2 of the user's own, in their words.
- `idea_sources`: the sources idea posts already used (newest last), so none is used twice.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

revision: str = "0024"
down_revision: str | None = "0023"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "profiles",
        sa.Column("idea_starters", JSONB, nullable=False,
                  server_default='["quote", "fact", "resource", "tip"]'),
    )  # fmt: skip
    op.add_column(
        "profiles", sa.Column("custom_starters", JSONB, nullable=False, server_default="[]")
    )
    op.add_column("profiles", sa.Column("idea_sources", JSONB, nullable=False, server_default="[]"))


def downgrade() -> None:
    for name in ("idea_sources", "custom_starters", "idea_starters"):
        op.drop_column("profiles", name)
