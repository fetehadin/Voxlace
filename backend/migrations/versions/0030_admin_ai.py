"""Admin → AI (FR-57): how the AI is doing, from `ai_calls` (numbers only, NFR-20).

The same numbers as `python -m app.dev ai-report`, for admins in the app: calls and failures
per UTC day, per model and per job, whose key paid, and the most common errors. Like every
admin function it checks the role first (ADR 0006).

Revision ID: 0030
Revises: 0029
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0030"
down_revision: str | None = "0029"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ADMIN_AI = """
CREATE FUNCTION admin_ai(p_days int DEFAULT 14) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp AS $$
DECLARE
  n int := least(greatest(coalesce(p_days, 14), 1), 90);
  d date := (now() AT TIME ZONE 'UTC')::date;
  result jsonb;
BEGIN
  PERFORM public.admin_assert();
  WITH c AS (
    SELECT * FROM public.ai_calls
    WHERE (created_at AT TIME ZONE 'UTC')::date > d - n
  ),
  days AS (SELECT generate_series(d - n + 1, d, interval '1 day')::date AS day)
  SELECT jsonb_build_object(
    'days', n,
    'calls', (SELECT count(*) FROM c),
    'failed', (SELECT count(*) FROM c WHERE NOT ok),
    'people', (SELECT count(DISTINCT user_id) FROM c),
    'guest_calls', (SELECT count(*) FROM c WHERE user_id IS NULL),
    'own_key_calls', (SELECT count(*) FROM c WHERE key_source = 'own'),
    'daily', (SELECT jsonb_agg(jsonb_build_object(
        'day', days.day,
        'calls', (SELECT count(*) FROM c WHERE (c.created_at AT TIME ZONE 'UTC')::date = days.day),
        'failed', (SELECT count(*) FROM c
                   WHERE (c.created_at AT TIME ZONE 'UTC')::date = days.day AND NOT c.ok))
      ORDER BY days.day) FROM days),
    'models', (SELECT coalesce(jsonb_agg(m ORDER BY (m->>'calls')::int DESC), '[]') FROM (
      SELECT jsonb_build_object(
        'provider', coalesce(provider, '-'), 'model', coalesce(model, '-'),
        'calls', count(*), 'failed', count(*) FILTER (WHERE NOT ok),
        'median_ms', percentile_disc(0.5) WITHIN GROUP (ORDER BY latency_ms)
          FILTER (WHERE ok),
        'p95_ms', percentile_disc(0.95) WITHIN GROUP (ORDER BY latency_ms) FILTER (WHERE ok),
        'tokens_in', coalesce(sum(prompt_tokens), 0),
        'tokens_out', coalesce(sum(output_tokens), 0) + coalesce(sum(thinking_tokens), 0)) AS m
      FROM c GROUP BY provider, model) x),
    'purposes', (SELECT coalesce(jsonb_agg(p ORDER BY (p->>'calls')::int DESC), '[]') FROM (
      SELECT jsonb_build_object('purpose', purpose, 'calls', count(*),
        'failed', count(*) FILTER (WHERE NOT ok)) AS p
      FROM c GROUP BY purpose) y),
    'errors', (SELECT coalesce(jsonb_agg(e ORDER BY (e->>'calls')::int DESC), '[]') FROM (
      SELECT jsonb_build_object('error', left(error, 120), 'calls', count(*)) AS e
      FROM c WHERE NOT ok AND error IS NOT NULL
      GROUP BY left(error, 120) ORDER BY count(*) DESC LIMIT 8) z)
  ) INTO result;
  RETURN result;
END $$"""


def upgrade() -> None:
    op.execute(ADMIN_AI)
    op.execute("REVOKE ALL ON FUNCTION admin_ai(int) FROM PUBLIC")
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'voxlace_app') THEN "
        "GRANT EXECUTE ON FUNCTION admin_ai(int) TO voxlace_app; END IF; END $$"
    )


def downgrade() -> None:
    op.execute("DROP FUNCTION IF EXISTS admin_ai(int)")
