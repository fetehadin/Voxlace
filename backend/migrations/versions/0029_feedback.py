"""Feedback (FR-64): anyone logged in sends it and sees their own with the team's reply; admins
see everyone's, set its status and reply (FR-57).

Users may only read and add their own rows, and only as "new" with no reply (RLS). They can't
change a row afterwards; marking replies as seen goes through `feedback_mark_seen()`, which
touches only that column of their own rows. Admins work through SECURITY DEFINER functions
that check the role first, like the rest of the admin panel (ADR 0006).

Revision ID: 0029
Revises: 0028
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0029"
down_revision: str | None = "0028"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

ME = "NULLIF(current_setting('app.user_id', true), '')::uuid"
DEFINER = "SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp"
GRANT_APP = (
    "DO $$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'voxlace_app') THEN "
    "GRANT EXECUTE ON FUNCTION {} TO voxlace_app; END IF; END $$"
)

TABLE = """
CREATE TABLE feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind varchar(8) NOT NULL CHECK (kind IN ('bug', 'idea', 'praise', 'other')),
  message text NOT NULL CHECK (char_length(btrim(message)) BETWEEN 3 AND 4000),
  page varchar(200) CHECK (page IS NULL OR page ~ '^/'),
  status varchar(12) NOT NULL DEFAULT 'new'
    CHECK (status IN ('new', 'in_progress', 'resolved', 'archived')),
  reply text CHECK (reply IS NULL OR char_length(btrim(reply)) BETWEEN 1 AND 4000),
  replied_at timestamptz,
  reply_seen_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
)"""

MARK_SEEN = f"""
CREATE FUNCTION feedback_mark_seen() RETURNS void
LANGUAGE sql VOLATILE {DEFINER} AS $$
  UPDATE public.feedback SET reply_seen_at = now()
  WHERE user_id = {ME} AND reply IS NOT NULL AND reply_seen_at IS NULL
$$"""

ADMIN_FEEDBACK = f"""
CREATE FUNCTION admin_feedback(p_status text DEFAULT NULL, p_limit int DEFAULT 100,
                               p_offset int DEFAULT 0)
RETURNS TABLE (id uuid, user_id uuid, email text, kind text, message text, page text,
               status text, reply text, replied_at timestamptz, created_at timestamptz,
               total bigint)
LANGUAGE plpgsql STABLE {DEFINER} AS $$
BEGIN
  PERFORM public.admin_assert();
  RETURN QUERY
    SELECT f.id, f.user_id, u.email::text, f.kind::text, f.message, f.page::text,
           f.status::text, f.reply, f.replied_at, f.created_at, count(*) OVER ()
    FROM public.feedback f JOIN public.users u ON u.id = f.user_id
    WHERE p_status IS NULL OR f.status = p_status
    ORDER BY f.created_at DESC
    LIMIT least(greatest(coalesce(p_limit, 100), 1), 500)
    OFFSET greatest(coalesce(p_offset, 0), 0);
END $$"""

ADMIN_FEEDBACK_COUNTS = f"""
CREATE FUNCTION admin_feedback_counts() RETURNS jsonb
LANGUAGE plpgsql STABLE {DEFINER} AS $$
BEGIN
  PERFORM public.admin_assert();
  RETURN jsonb_build_object(
    'new', (SELECT count(*) FROM public.feedback WHERE status = 'new'),
    'open', (SELECT count(*) FROM public.feedback WHERE status IN ('new', 'in_progress')));
END $$"""

# p_reply: NULL leaves the reply as it is; '' removes it. Any admin may answer feedback.
ADMIN_UPDATE_FEEDBACK = f"""
CREATE FUNCTION admin_update_feedback(p_id uuid, p_status text, p_reply text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql VOLATILE {DEFINER} AS $$
DECLARE
  v_user uuid;
  v_reply text := nullif(btrim(p_reply), '');
BEGIN
  PERFORM public.admin_assert();
  SELECT f.user_id INTO v_user FROM public.feedback f WHERE f.id = p_id;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'no such feedback' USING ERRCODE = 'P0002';
  END IF;
  UPDATE public.feedback f SET
    status = p_status,
    reply = CASE WHEN p_reply IS NULL THEN f.reply ELSE v_reply END,
    replied_at = CASE WHEN p_reply IS NULL THEN f.replied_at
                      WHEN v_reply IS NULL THEN NULL ELSE now() END,
    reply_seen_at = CASE WHEN p_reply IS NULL THEN f.reply_seen_at ELSE NULL END,
    updated_at = now()
  WHERE f.id = p_id;
  PERFORM public.admin_log(
    CASE WHEN p_reply IS NULL THEN 'feedback.status' ELSE 'feedback.reply' END,
    v_user, jsonb_build_object('feedback', p_id, 'status', p_status));
END $$"""

FUNCTIONS = (
    ("feedback_mark_seen()", MARK_SEEN),
    ("admin_feedback(text, int, int)", ADMIN_FEEDBACK),
    ("admin_feedback_counts()", ADMIN_FEEDBACK_COUNTS),
    ("admin_update_feedback(uuid, text, text)", ADMIN_UPDATE_FEEDBACK),
)


def upgrade() -> None:
    op.execute(TABLE)
    op.execute("CREATE INDEX feedback_user ON feedback (user_id, created_at DESC)")
    op.execute("CREATE INDEX feedback_status ON feedback (status, created_at DESC)")
    op.execute("ALTER TABLE feedback ENABLE ROW LEVEL SECURITY")
    # Read and add your own; no update or delete policy, so a sent row is the team's.
    op.execute(f"CREATE POLICY feedback_read_own ON feedback FOR SELECT USING (user_id = {ME})")
    op.execute(
        "CREATE POLICY feedback_add_own ON feedback FOR INSERT WITH CHECK ("
        f"user_id = {ME} AND status = 'new' AND reply IS NULL AND replied_at IS NULL "
        "AND reply_seen_at IS NULL)"
    )
    for name, sql in FUNCTIONS:
        op.execute(sql)
        op.execute(f"REVOKE ALL ON FUNCTION {name} FROM PUBLIC")
        op.execute(GRANT_APP.format(name))


def downgrade() -> None:
    for name, _ in reversed(FUNCTIONS):
        op.execute(f"DROP FUNCTION IF EXISTS {name}")
    op.execute("DROP TABLE IF EXISTS feedback")
