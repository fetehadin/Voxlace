"""Follow-ups from STATUS.md that need a migration (rule 7: 0007 itself stays as it is).

1. users_waiting_for_embeddings() runs with the table owner's rights (SECURITY DEFINER), so
   it now names exactly what it means: search_path pg_catalog, public, pg_temp and
   public.source_posts. A temporary table called source_posts can't stand in for the real
   one. It still returns only user ids (NFR-14).
2. Drafts from before threads (0007 gave each its own thread) have no card for their first
   version, so the chat starts at v2. Each gets the same empty assistant message the app
   writes for a new draft, dated with that version (FR-46).
3. 0007 cut those threads' titles at 80 characters; the app cuts at 60 with "…". Only
   titles 0007 wrote are changed: a chat the user renamed keeps its name (up to 120).
4. The least time between two posts on one platform (FR-45: 2 h X, 3 h Telegram, 4 h
   LinkedIn) moves from code into platform_profiles, with the platform's other rules
   (rule 8).

Revision ID: 0033
Revises: 0032
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0033"
down_revision: str | None = "0032"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

GAPS = {"x": 120, "telegram": 180, "linkedin": 240}

# Runs as the table owner, so RLS doesn't hide rows. Only threads 0007 made (they borrowed
# the draft's id), and only a first version with no message pointing at it. Safe to rerun.
FIRST_CARDS = """
INSERT INTO draft_messages (user_id, thread_id, draft_id, role, text, draft_version_id, created_at)
SELECT d.user_id, d.thread_id, d.id, 'assistant', '', v.id, v.created_at
FROM drafts d
JOIN LATERAL (
    SELECT id, created_at FROM draft_versions
    WHERE draft_id = d.id ORDER BY created_at, id LIMIT 1
) v ON true
WHERE d.thread_id = d.id
  AND NOT EXISTS (SELECT FROM draft_messages m WHERE m.draft_version_id = v.id)
"""

# The app's rule (thread_title): the trimmed first line; past 60, 59 characters with
# trailing spaces removed, then "…". Only a title still as 0007 wrote it: a renamed chat
# keeps its name.
SHORT_TITLES = """
UPDATE threads t
SET title = regexp_replace(left(btrim(t.title), 59), '\\s+$', '') || '…'
FROM drafts d
WHERE d.id = t.id
  AND t.title = left(split_part(d.topic, E'\\n', 1), 80)
  AND length(btrim(t.title)) > 60
"""


def upgrade() -> None:
    op.execute(
        """
        CREATE OR REPLACE FUNCTION users_waiting_for_embeddings() RETURNS SETOF uuid
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
            SELECT DISTINCT user_id FROM public.source_posts
            WHERE embedding IS NULL AND excluded = false
        $$
        """
    )

    op.execute(FIRST_CARDS)
    op.execute(SHORT_TITLES)

    op.add_column(
        "platform_profiles",
        sa.Column("post_gap_minutes", sa.Integer(), server_default="120", nullable=False),
    )
    op.create_check_constraint(
        "post_gap_minutes", "platform_profiles", "post_gap_minutes BETWEEN 0 AND 1440"
    )
    for platform, minutes in GAPS.items():
        op.execute(
            sa.text(
                "UPDATE platform_profiles SET post_gap_minutes = :m WHERE platform = :p"
            ).bindparams(m=minutes, p=platform)
        )


def downgrade() -> None:
    op.drop_constraint("ck_platform_profiles_post_gap_minutes", "platform_profiles")
    op.drop_column("platform_profiles", "post_gap_minutes")
    # The cut titles and the added cards stay: they're what the app writes anyway, and the
    # longer titles can't be rebuilt from a cut one. Put the function back as 0007 had it.
    op.execute(
        """
        CREATE OR REPLACE FUNCTION users_waiting_for_embeddings() RETURNS SETOF uuid
        LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
            SELECT DISTINCT user_id FROM source_posts
            WHERE embedding IS NULL AND excluded = false
        $$
        """
    )
