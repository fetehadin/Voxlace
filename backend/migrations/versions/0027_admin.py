"""The admin panel (FR-57): admin roles, the audit log, active days, and the admin functions.

Who is an admin lives in `admins`, which the app role can't read or write. Everything an admin
sees goes through a SECURITY DEFINER function below that first checks the caller (the
transaction's `app.user_id`) is in `admins`; anyone else gets SQLSTATE 42501, even if an
endpoint forgot its check. The functions return counts, never post text (NFR-20).

`usage_daily` is a normal user-owned table under RLS: one row per person per UTC day they used
the app, with how many times they opened it. Deleting an account deletes its rows.

Revision ID: 0027
Revises: 0026
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0027"
down_revision: str | None = "0026"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

CURRENT_USER = "NULLIF(current_setting('app.user_id', true), '')::uuid"
DEFINER = "SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp"

GRANT_APP = (
    "DO $$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'voxlace_app') THEN "
    "GRANT EXECUTE ON FUNCTION {} TO voxlace_app; END IF; END $$"
)
REVOKE_APP = (
    "DO $$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'voxlace_app') THEN "
    "REVOKE ALL ON TABLE {} FROM voxlace_app; END IF; END $$"
)

MY_ADMIN_ROLE = f"""
CREATE FUNCTION my_admin_role() RETURNS text
LANGUAGE sql STABLE {DEFINER} AS $$
  SELECT role FROM public.admins WHERE user_id = {CURRENT_USER}
$$"""

# Internal guard: every admin_* function calls it first. Not executable by the app role.
ADMIN_ASSERT = f"""
CREATE FUNCTION admin_assert(need_super boolean DEFAULT false) RETURNS void
LANGUAGE plpgsql STABLE {DEFINER} AS $$
DECLARE r text := public.my_admin_role();
BEGIN
  IF r IS NULL OR (need_super AND r <> 'super') THEN
    RAISE EXCEPTION '%', CASE WHEN need_super THEN 'super admins only' ELSE 'admins only' END
      USING ERRCODE = '42501';
  END IF;
END $$"""

# Records one admin action. Emails are copied in so the line outlives a deleted account.
ADMIN_LOG = f"""
CREATE FUNCTION admin_log(p_action text, p_target uuid DEFAULT NULL,
                          p_details jsonb DEFAULT '{{}}') RETURNS void
LANGUAGE plpgsql VOLATILE {DEFINER} AS $$
BEGIN
  PERFORM public.admin_assert();
  INSERT INTO public.admin_audit (admin_id, admin_email, action, target_user, target_email, details)
  VALUES ({CURRENT_USER},
          coalesce((SELECT email FROM public.users WHERE id = {CURRENT_USER}), ''),
          p_action, p_target,
          (SELECT email FROM public.users WHERE id = p_target),
          coalesce(p_details, '{{}}'));
END $$"""

ADMIN_AUDIT_LOG = f"""
CREATE FUNCTION admin_audit_log(p_limit int DEFAULT 100, p_before bigint DEFAULT NULL,
                                p_target uuid DEFAULT NULL)
RETURNS TABLE (id bigint, admin_email text, action text, target_user uuid, target_email text,
               target_exists boolean, details jsonb, created_at timestamptz)
LANGUAGE plpgsql STABLE {DEFINER} AS $$
BEGIN
  PERFORM public.admin_assert();
  RETURN QUERY
    SELECT a.id, a.admin_email, a.action::text, a.target_user, a.target_email,
           EXISTS (SELECT 1 FROM public.users u WHERE u.id = a.target_user),
           a.details, a.created_at
    FROM public.admin_audit a
    WHERE (p_target IS NULL OR a.target_user = p_target)
      AND (p_before IS NULL OR a.id < p_before)
    ORDER BY a.id DESC
    LIMIT least(greatest(coalesce(p_limit, 100), 1), 500);
END $$"""

# Days are UTC days (CLAUDE.md rule 6); the UI says so.
ADMIN_OVERVIEW = f"""
CREATE FUNCTION admin_overview() RETURNS jsonb
LANGUAGE plpgsql STABLE {DEFINER} AS $$
DECLARE
  d date := (now() AT TIME ZONE 'UTC')::date;
  result jsonb;
BEGIN
  PERFORM public.admin_assert();
  WITH days AS (SELECT generate_series(d - 29, d, interval '1 day')::date AS day),
  daily AS (
    SELECT days.day,
      (SELECT count(*) FROM public.usage_daily u WHERE u.day = days.day) AS people,
      (SELECT coalesce(sum(u.visits), 0) FROM public.usage_daily u WHERE u.day = days.day)
        AS visits,
      (SELECT count(*) FROM public.users x
        WHERE (x.created_at AT TIME ZONE 'UTC')::date = days.day) AS signups
    FROM days)
  SELECT jsonb_build_object(
    'accounts', (SELECT count(*) FROM public.users),
    'new_7d', (SELECT count(*) FROM public.users WHERE created_at > now() - interval '7 days'),
    'active_today', (SELECT count(*) FROM public.usage_daily WHERE day = d),
    'active_7d', (SELECT count(DISTINCT user_id) FROM public.usage_daily WHERE day > d - 7),
    'active_30d', (SELECT count(DISTINCT user_id) FROM public.usage_daily WHERE day > d - 30),
    'visits_30d', (SELECT coalesce(sum(visits), 0) FROM public.usage_daily WHERE day > d - 30),
    'returning_30d', (SELECT count(*) FROM (SELECT user_id FROM public.usage_daily
        WHERE day > d - 30 GROUP BY user_id HAVING count(*) >= 2) r),
    -- Week-1 retention: of the people who joined 8 to 37 days ago, how many used Voxlace
    -- again 7 to 13 days after joining.
    'retention_cohort', (SELECT count(*) FROM public.users x
        WHERE (x.created_at AT TIME ZONE 'UTC')::date BETWEEN d - 37 AND d - 8),
    'retention_d7', (SELECT count(*) FROM public.users x
        WHERE (x.created_at AT TIME ZONE 'UTC')::date BETWEEN d - 37 AND d - 8
          AND EXISTS (SELECT 1 FROM public.usage_daily u WHERE u.user_id = x.id
            AND u.day BETWEEN (x.created_at AT TIME ZONE 'UTC')::date + 7
                          AND (x.created_at AT TIME ZONE 'UTC')::date + 13)),
    'chats', (SELECT count(*) FROM public.threads),
    'checkins', (SELECT count(*) FROM public.checkins),
    'drafts', (SELECT count(*) FROM public.drafts WHERE guest_receipt_id IS NULL),
    'drafts_by_platform', (SELECT coalesce(jsonb_object_agg(platform, n), '{{}}') FROM (
        SELECT platform, count(*) AS n FROM public.drafts WHERE guest_receipt_id IS NULL
        GROUP BY platform) p),
    'posted', (SELECT count(*) FROM public.drafts WHERE published_at IS NOT NULL),
    'drafts_7d', (SELECT count(*) FROM public.drafts
        WHERE guest_receipt_id IS NULL AND created_at > now() - interval '7 days'),
    'posted_7d', (SELECT count(*) FROM public.drafts
        WHERE guest_receipt_id IS NULL AND created_at > now() - interval '7 days'
          AND published_at IS NOT NULL),
    'ai_calls_today', (SELECT count(*) FROM public.ai_calls
        WHERE (created_at AT TIME ZONE 'UTC')::date = d),
    'ai_failed_today', (SELECT count(*) FROM public.ai_calls
        WHERE (created_at AT TIME ZONE 'UTC')::date = d AND NOT ok),
    'bot_failed_7d', (SELECT count(*) FROM public.drafts
        WHERE bot_failed_at > now() - interval '7 days'),
    'admins', (SELECT count(*) FROM public.admins),
    'daily', (SELECT jsonb_agg(jsonb_build_object('day', day, 'people', people,
        'visits', visits, 'signups', signups) ORDER BY day) FROM daily)
  ) INTO result;
  RETURN result;
END $$"""

FUNCTIONS = (
    ("my_admin_role()", MY_ADMIN_ROLE, True),
    ("admin_assert(boolean)", ADMIN_ASSERT, False),
    ("admin_log(text, uuid, jsonb)", ADMIN_LOG, False),
    ("admin_audit_log(int, bigint, uuid)", ADMIN_AUDIT_LOG, True),
    ("admin_overview()", ADMIN_OVERVIEW, True),
)


def upgrade() -> None:
    op.execute(
        "CREATE TABLE admins ("
        " user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,"
        " role varchar(8) NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super')),"
        " added_by uuid REFERENCES users(id) ON DELETE SET NULL,"
        " created_at timestamptz NOT NULL DEFAULT now())"
    )
    # Kept when the admin or the target is deleted: "who deleted this account" must outlive it.
    op.execute(
        "CREATE TABLE admin_audit ("
        " id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,"
        " admin_id uuid REFERENCES users(id) ON DELETE SET NULL,"
        " admin_email text NOT NULL,"
        " action varchar(40) NOT NULL CHECK (action ~ '^[a-z_.]{1,40}$'),"
        " target_user uuid,"
        " target_email text,"
        " details jsonb NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(details) = 'object'),"
        " created_at timestamptz NOT NULL DEFAULT now())"
    )
    op.execute("CREATE INDEX admin_audit_target ON admin_audit (target_user, id DESC)")
    # No policies: the app role sees no rows even if a grant slipped back in.
    for table in ("admins", "admin_audit"):
        op.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
        op.execute(REVOKE_APP.format(table))

    op.execute(
        "CREATE TABLE usage_daily ("
        " user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,"
        " day date NOT NULL,"
        " visits integer NOT NULL DEFAULT 1 CHECK (visits BETWEEN 1 AND 500),"
        " PRIMARY KEY (user_id, day))"
    )
    op.execute("CREATE INDEX usage_daily_day ON usage_daily (day)")
    op.execute("ALTER TABLE usage_daily ENABLE ROW LEVEL SECURITY")
    op.execute(
        "CREATE POLICY usage_daily_own_rows ON usage_daily "
        f"USING (user_id = {CURRENT_USER}) WITH CHECK (user_id = {CURRENT_USER})"
    )

    for name, sql, app_may_call in FUNCTIONS:
        op.execute(sql)
        op.execute(f"REVOKE ALL ON FUNCTION {name} FROM PUBLIC")
        if app_may_call:
            op.execute(GRANT_APP.format(name))


def downgrade() -> None:
    for name, _, _ in reversed(FUNCTIONS):
        op.execute(f"DROP FUNCTION IF EXISTS {name}")
    op.execute("DROP TABLE IF EXISTS usage_daily")
    op.execute("DROP TABLE IF EXISTS admin_audit")
    op.execute("DROP TABLE IF EXISTS admins")
