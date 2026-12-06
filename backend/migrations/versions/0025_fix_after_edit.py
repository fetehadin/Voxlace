"""Fix mistakes after a hand edit (6 Dec 2026)

Revision ID: 0025
Revises: 0024
Create Date: 2026-12-06 18:00:00

Additive only, no policy change (both tables already belong to the user's rows):
- `profiles.fix_after_edit`: the Profile toggle "Fix mistakes after I edit", on by default.
- `draft_versions.typed_text`: the person's exact words when the saved text was corrected,
  so "Undo fixes" can bring them back. NULL when nothing was changed.
- `draft_versions.fix`: what the check did: fixed, clean, kept (a fix broke a rule and was
  dropped), limit (daily limit), busy (the AI was down). NULL when no check ran.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0025"
down_revision: str | None = "0024"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column(
        "profiles",
        sa.Column("fix_after_edit", sa.Boolean, nullable=False, server_default=sa.true()),
    )
    op.add_column("draft_versions", sa.Column("typed_text", sa.Text, nullable=True))
    op.add_column("draft_versions", sa.Column("fix", sa.String(16), nullable=True))


def downgrade() -> None:
    op.drop_column("draft_versions", "fix")
    op.drop_column("draft_versions", "typed_text")
    op.drop_column("profiles", "fix_after_edit")
