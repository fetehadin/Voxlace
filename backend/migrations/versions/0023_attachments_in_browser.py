"""Attachments stay in the browser (FR-58, ADR 0003)

Revision ID: 0023
Revises: 0022
Create Date: 2026-12-03 12:00:00

Drops `draft_pictures` (ADR 0002's server copies; the owner agreed on 3 Dec 2026, and no screen
ever wrote to it) and gives `drafts` an `attachments` list: each file's kind, type, size, name
and SHA-256, never the file. `platform_profiles.media_char_limit` stays: Telegram's 1,024
caption limit still applies.

The bot's due list skips drafts with attachments: at their time the server has no file to send,
so they become due for the user instead.
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects.postgresql import JSONB

CURRENT_USER = "NULLIF(current_setting('app.user_id', true), '')::uuid"
FUNCTION = "telegram_drafts_due(interval)"

revision: str = "0023"
down_revision: str | None = "0022"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _due_function(only_without_attachments: bool) -> str:
    extra = "AND d.attachments = '[]'::jsonb " if only_without_attachments else ""
    return (
        "CREATE OR REPLACE FUNCTION telegram_drafts_due(max_late interval) "
        "RETURNS TABLE(user_id uuid, draft_id uuid) "
        "LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp "
        "AS $$ SELECT d.user_id, d.id FROM public.drafts d "
        "JOIN public.telegram_channels c ON c.user_id = d.user_id AND c.can_post "
        "WHERE d.platform = 'telegram' AND d.status = 'approved' "
        "AND d.bot_failed_at IS NULL AND d.scheduled_for <= now() "
        f"AND d.scheduled_for > now() - max_late {extra}"
        "ORDER BY d.scheduled_for $$"
    )


def upgrade() -> None:
    op.drop_table("draft_pictures")
    op.add_column(
        "drafts",
        sa.Column("attachments", JSONB(), server_default=sa.text("'[]'::jsonb"), nullable=False),
    )
    op.execute(_due_function(only_without_attachments=True))  # keeps its grants


def downgrade() -> None:
    op.execute(_due_function(only_without_attachments=False))
    op.drop_column("drafts", "attachments")
    op.create_table(
        "draft_pictures",
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), primary_key=True),
        sa.Column(
            "user_id",
            sa.Uuid(),
            sa.ForeignKey("users.id", ondelete="CASCADE", name="fk_draft_pictures_user_id_users"),
            nullable=False,
        ),
        sa.Column(
            "draft_id",
            sa.Uuid(),
            sa.ForeignKey(
                "drafts.id", ondelete="CASCADE", name="fk_draft_pictures_draft_id_drafts"
            ),
            nullable=False,
        ),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("file_name", sa.String(64), nullable=False),
        sa.Column("content_type", sa.String(32), nullable=False),
        sa.Column("bytes", sa.Integer(), nullable=False),
        sa.Column("width", sa.Integer(), nullable=False),
        sa.Column("height", sa.Integer(), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
    )
    op.create_index("ix_draft_pictures_draft_id", "draft_pictures", ["draft_id"])
    op.execute("ALTER TABLE draft_pictures ENABLE ROW LEVEL SECURITY")
    op.execute(
        "CREATE POLICY draft_pictures_own_rows ON draft_pictures "
        f"USING (user_id = {CURRENT_USER}) WITH CHECK (user_id = {CURRENT_USER})"
    )
