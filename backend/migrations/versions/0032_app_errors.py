"""Unexpected server errors are logged, for Admin → System (FR-57, NFR-20).

When a request crashes, the user sees "Something went wrong" with a short reference, and one
row lands here with the same reference. Only what's needed to find the bug: the request id,
method, route template, status, the error's type and where in our code it happened. Never
its message, the request body, post text, prompts or keys: an error message can quote any of
those.

Like ai_calls: the app role may insert rows (no user, so the app role can't read them back)
but never read them; admins read them through admin_errors(), which checks the role first
(ADR 0006). Rows older than 90 days are removed when an admin opens the list.

Revision ID: 0032
Revises: 0031
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0032"
down_revision: str | None = "0031"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ADMIN_ERRORS = """
CREATE FUNCTION admin_errors(p_days int DEFAULT 14) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  n int := least(greatest(coalesce(p_days, 14), 1), 90);
  d date := (now() AT TIME ZONE 'UTC')::date;
  result jsonb;
BEGIN
  PERFORM public.admin_assert();
  DELETE FROM public.app_errors WHERE created_at < now() - interval '90 days';
  WITH e AS (
    SELECT * FROM public.app_errors WHERE (created_at AT TIME ZONE 'UTC')::date > d - n
  ),
  days AS (SELECT generate_series(d - n + 1, d, interval '1 day')::date AS day)
  SELECT jsonb_build_object(
    'days', n,
    'total', (SELECT count(*) FROM e),
    'daily', (SELECT jsonb_agg(jsonb_build_object(
        'day', days.day,
        'errors', (SELECT count(*) FROM e WHERE (e.created_at AT TIME ZONE 'UTC')::date = days.day))
      ORDER BY days.day) FROM days),
    'kinds', (SELECT coalesce(jsonb_agg(k ORDER BY (k->>'count')::int DESC), '[]') FROM (
      SELECT jsonb_build_object('error_type', error_type, 'location', location,
        'count', count(*), 'last_at', max(created_at)) AS k
      FROM e GROUP BY error_type, location ORDER BY count(*) DESC LIMIT 10) x),
    'recent', (SELECT coalesce(jsonb_agg(r ORDER BY r->>'created_at' DESC), '[]') FROM (
      SELECT jsonb_build_object('request_id', request_id, 'method', method, 'route', route,
        'status', status, 'error_type', error_type, 'location', location,
        'created_at', created_at) AS r
      FROM e ORDER BY created_at DESC LIMIT 30) y)
  ) INTO result;
  RETURN result;
END $$"""


def upgrade() -> None:
    op.create_table(
        "app_errors",
        sa.Column("id", sa.Uuid(), server_default=sa.text("gen_random_uuid()"), nullable=False),
        sa.Column("request_id", sa.String(32), nullable=False),
        sa.Column("method", sa.String(8), nullable=False),
        sa.Column("route", sa.String(200), nullable=False),
        sa.Column("status", sa.SmallInteger(), nullable=False),
        sa.Column("error_type", sa.String(120), nullable=False),
        sa.Column("location", sa.String(300), nullable=False),
        sa.Column(
            "created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False
        ),
        sa.PrimaryKeyConstraint("id", name=op.f("pk_app_errors")),
    )
    op.create_index("ix_app_errors_created_at", "app_errors", ["created_at"])
    op.execute("ALTER TABLE app_errors ENABLE ROW LEVEL SECURITY")
    # Insert only: no SELECT, UPDATE or DELETE policy, so the app role reads nothing back.
    op.execute("CREATE POLICY app_errors_insert ON app_errors FOR INSERT WITH CHECK (true)")
    op.execute(ADMIN_ERRORS)
    op.execute("REVOKE ALL ON FUNCTION admin_errors(int) FROM PUBLIC")
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'voxlace_app') THEN "
        "GRANT EXECUTE ON FUNCTION admin_errors(int) TO voxlace_app; END IF; END $$"
    )


def downgrade() -> None:
    op.execute("DROP FUNCTION IF EXISTS admin_errors(int)")
    op.drop_table("app_errors")
