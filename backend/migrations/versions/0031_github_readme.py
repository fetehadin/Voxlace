"""GitHub repos keep a short, cleaned excerpt of their README (FR-14).

Drafts from GitHub activity used to know a repo only by its name. The README says what the
project is, so the AI can explain it as background. Only the README is read, never code; it is
scrubbed for secrets and cut short before it's stored. `readme_checked_at` lets the daily job
refresh it about once a week instead of on every run.

Revision ID: 0031
Revises: 0030
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0031"
down_revision: str | None = "0030"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.add_column("github_repos", sa.Column("readme", sa.Text(), server_default="", nullable=False))
    op.add_column(
        "github_repos", sa.Column("readme_checked_at", sa.DateTime(timezone=True), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("github_repos", "readme_checked_at")
    op.drop_column("github_repos", "readme")
