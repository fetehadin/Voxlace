"""Learn only from posts the person edited (FR-63, ADR 0005)

Revision ID: 0026
Revises: 0025
Create Date: 2026-12-06 19:00:00

Data only, no schema change. A posted draft joins the person's own posts ("Written in
Voxlace") only when they edited it by hand at least once before posting.
- Posts already learned from a draft that was never edited by hand are excluded (not deleted):
  they stay in Profile → Your posts, marked Excluded, and the person can include them again.
- Posted drafts that were edited by hand but aren't among the person's posts yet are added,
  with no embedding, so the embedding queue picks them up.
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0026"
down_revision: str | None = "0025"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

EDITED = """
    EXISTS (SELECT 1 FROM draft_versions v
            WHERE v.draft_id = d.id AND v.instruction = 'Edited by hand')
"""


EXCLUDE_UNEDITED = f"""
        UPDATE source_posts sp SET excluded = true, pinned = false
        WHERE sp.origin = 'voxlace' AND sp.excluded = false
          AND NOT EXISTS (
            SELECT 1 FROM drafts d
            WHERE 'voxlace:' || d.id::text = sp.external_id AND d.user_id = sp.user_id
              AND {EDITED}
          )
"""

ADD_EDITED = f"""
        INSERT INTO source_posts (user_id, platform, origin, external_id, text, posted_at)
        SELECT d.user_id, d.platform, 'voxlace', 'voxlace:' || d.id::text,
               (SELECT v.text FROM draft_versions v WHERE v.draft_id = d.id
                ORDER BY v.created_at DESC LIMIT 1),
               d.published_at
        FROM drafts d
        WHERE d.status = 'published' AND d.published_at IS NOT NULL AND {EDITED}
        ON CONFLICT (user_id, platform, external_id) DO NOTHING
"""


def upgrade() -> None:
    op.execute(EXCLUDE_UNEDITED)
    op.execute(ADD_EDITED)


def downgrade() -> None:
    pass  # data only: the excluded posts can be included again from Profile → Your posts
