"""Admin users (FR-57): the Users tab, suspending, deleting, and giving admin access.

Regular admins see the list and one person's counts. Only super admins act on accounts:
suspend or lift it, delete, and give or take admin access. Nobody can act on themselves, and
an admin must lose admin access before they can be suspended or deleted, so there is always a
super admin. Every action writes an audit line first.

`users.suspended_until` (9999-12-31 = until lifted) is changed only by these functions: a
trigger refuses the change from the app role, so a user can never lift their own suspension.

Revision ID: 0028
Revises: 0027
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0028"
down_revision: str | None = "0027"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

DEFINER = "SECURITY DEFINER SET search_path = pg_catalog, public, pg_temp"
GRANT_APP = (
    "DO $$ BEGIN IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'voxlace_app') THEN "
    "GRANT EXECUTE ON FUNCTION {} TO voxlace_app; END IF; END $$"
)
ME = "NULLIF(current_setting('app.user_id', true), '')::uuid"

GUARD_SUSPENSION = """
CREATE FUNCTION users_guard_suspension() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.suspended_until IS DISTINCT FROM OLD.suspended_until
     AND current_user <> (SELECT tableowner FROM pg_catalog.pg_tables
                          WHERE schemaname = 'public' AND tablename = 'users') THEN
    RAISE EXCEPTION 'only an admin can change a suspension' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END $$"""

LAST_ACTIVE = "(SELECT max(d.day) FROM public.usage_daily d WHERE d.user_id = u.id)"

ADMIN_USERS = f"""
CREATE FUNCTION admin_users(p_query text DEFAULT NULL, p_limit int DEFAULT 50,
                            p_offset int DEFAULT 0)
RETURNS TABLE (id uuid, email text, created_at timestamptz, last_active date, drafts bigint,
               posted bigint, role text, suspended_until timestamptz, total bigint)
LANGUAGE plpgsql STABLE {DEFINER} AS $$
BEGIN
  PERFORM public.admin_assert();
  RETURN QUERY
    SELECT u.id, u.email::text, u.created_at, {LAST_ACTIVE},
      (SELECT count(*) FROM public.drafts x WHERE x.user_id = u.id),
      (SELECT count(*) FROM public.drafts x WHERE x.user_id = u.id
        AND x.published_at IS NOT NULL),
      a.role::text, u.suspended_until, count(*) OVER ()
    FROM public.users u LEFT JOIN public.admins a ON a.user_id = u.id
    WHERE p_query IS NULL OR btrim(p_query) = ''
       OR u.email ILIKE '%' || replace(replace(replace(btrim(p_query), '\\', '\\\\'),
                                       '%', '\\%'), '_', '\\_') || '%'
    ORDER BY u.created_at DESC
    LIMIT least(greatest(coalesce(p_limit, 50), 1), 200)
    OFFSET greatest(coalesce(p_offset, 0), 0);
END $$"""

ADMIN_USER = f"""
CREATE FUNCTION admin_user(p_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE {DEFINER} AS $$
DECLARE result jsonb;
BEGIN
  PERFORM public.admin_assert();
  SELECT jsonb_build_object(
    'id', u.id, 'email', u.email, 'created_at', u.created_at, 'timezone', u.timezone,
    'last_active', {LAST_ACTIVE},
    'active_days_30d', (SELECT count(*) FROM public.usage_daily d WHERE d.user_id = u.id
        AND d.day > (now() AT TIME ZONE 'UTC')::date - 30),
    'role', a.role, 'suspended_until', u.suspended_until,
    'chats', (SELECT count(*) FROM public.threads t WHERE t.user_id = u.id),
    'checkins', (SELECT count(*) FROM public.checkins c WHERE c.user_id = u.id),
    'posts', (SELECT count(*) FROM public.source_posts p WHERE p.user_id = u.id),
    'drafts', (SELECT count(*) FROM public.drafts x WHERE x.user_id = u.id),
    'posted', (SELECT count(*) FROM public.drafts x WHERE x.user_id = u.id
        AND x.published_at IS NOT NULL),
    'drafts_7d', (SELECT count(*) FROM public.drafts x WHERE x.user_id = u.id
        AND x.created_at > now() - interval '7 days'),
    'posted_7d', (SELECT count(*) FROM public.drafts x WHERE x.user_id = u.id
        AND x.created_at > now() - interval '7 days' AND x.published_at IS NOT NULL),
    'ai_calls_30d', (SELECT count(*) FROM public.ai_calls c WHERE c.user_id = u.id
        AND c.created_at > now() - interval '30 days'),
    'telegram', EXISTS (SELECT 1 FROM public.telegram_channels c WHERE c.user_id = u.id),
    'github', EXISTS (SELECT 1 FROM public.github_connections g WHERE g.user_id = u.id))
  INTO result
  FROM public.users u LEFT JOIN public.admins a ON a.user_id = u.id
  WHERE u.id = p_id;
  IF result IS NULL THEN
    RAISE EXCEPTION 'no such user' USING ERRCODE = 'P0002';
  END IF;
  RETURN result;
END $$"""

# Shared checks for acting on someone else: a super admin, not yourself, the account exists.
ADMIN_TARGET = f"""
CREATE FUNCTION admin_target(p_user uuid) RETURNS void
LANGUAGE plpgsql STABLE {DEFINER} AS $$
BEGIN
  PERFORM public.admin_assert(true);
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_user) THEN
    RAISE EXCEPTION 'no such user' USING ERRCODE = 'P0002';
  END IF;
  IF p_user = {ME} THEN
    RAISE EXCEPTION 'you can''t do this to your own account' USING ERRCODE = '22023';
  END IF;
END $$"""

ADMIN_SET_ROLE = f"""
CREATE FUNCTION admin_set_role(p_user uuid, p_role text) RETURNS void
LANGUAGE plpgsql VOLATILE {DEFINER} AS $$
DECLARE v_old text;
BEGIN
  PERFORM public.admin_target(p_user);
  IF p_role IS NOT NULL AND p_role NOT IN ('admin', 'super') THEN
    RAISE EXCEPTION 'unknown admin role' USING ERRCODE = '22023';
  END IF;
  SELECT role INTO v_old FROM public.admins WHERE user_id = p_user;
  IF p_role IS NULL THEN
    IF v_old IS NOT NULL THEN
      PERFORM public.admin_log('admin.revoke', p_user, jsonb_build_object('role', v_old));
      DELETE FROM public.admins WHERE user_id = p_user;
    END IF;
  ELSIF v_old IS DISTINCT FROM p_role THEN
    PERFORM public.admin_log('admin.grant', p_user,
      jsonb_build_object('role', p_role, 'was', v_old));
    INSERT INTO public.admins (user_id, role, added_by) VALUES (p_user, p_role, {ME})
      ON CONFLICT (user_id) DO UPDATE SET role = EXCLUDED.role;
  END IF;
END $$"""

# p_until NULL lifts it; 9999-12-31 means until lifted (psycopg can't load 'infinity').
ADMIN_SUSPEND = f"""
CREATE FUNCTION admin_suspend(p_user uuid, p_until timestamptz) RETURNS void
LANGUAGE plpgsql VOLATILE {DEFINER} AS $$
BEGIN
  PERFORM public.admin_target(p_user);
  IF p_until IS NOT NULL THEN
    IF EXISTS (SELECT 1 FROM public.admins WHERE user_id = p_user) THEN
      RAISE EXCEPTION 'remove their admin access first' USING ERRCODE = '22023';
    END IF;
    IF p_until <= now() THEN
      RAISE EXCEPTION 'pick a time in the future' USING ERRCODE = '22023';
    END IF;
  END IF;
  PERFORM public.admin_log(CASE WHEN p_until IS NULL THEN 'user.unsuspend' ELSE 'user.suspend' END,
    p_user, CASE WHEN p_until IS NULL THEN '{{}}'::jsonb
      ELSE jsonb_build_object('until', p_until) END);
  UPDATE public.users SET suspended_until = p_until WHERE id = p_user;
END $$"""

# Everything of theirs cascades from users. The audit line is written first and survives.
ADMIN_DELETE_USER = f"""
CREATE FUNCTION admin_delete_user(p_user uuid) RETURNS void
LANGUAGE plpgsql VOLATILE {DEFINER} AS $$
BEGIN
  PERFORM public.admin_target(p_user);
  IF EXISTS (SELECT 1 FROM public.admins WHERE user_id = p_user) THEN
    RAISE EXCEPTION 'remove their admin access first' USING ERRCODE = '22023';
  END IF;
  PERFORM public.admin_log('user.delete', p_user);
  DELETE FROM public.users WHERE id = p_user;
END $$"""

# The bot doesn't post for a suspended account (0023's function plus the users join).
TELEGRAM_DUE = (
    "CREATE OR REPLACE FUNCTION telegram_drafts_due(max_late interval) "
    "RETURNS TABLE(user_id uuid, draft_id uuid) "
    f"LANGUAGE sql STABLE {DEFINER} "
    "AS $$ SELECT d.user_id, d.id FROM public.drafts d "
    "JOIN public.telegram_channels c ON c.user_id = d.user_id AND c.can_post "
    "JOIN public.users u ON u.id = d.user_id "
    "AND (u.suspended_until IS NULL OR u.suspended_until <= now()) "
    "WHERE d.platform = 'telegram' AND d.status = 'approved' "
    "AND d.bot_failed_at IS NULL AND d.scheduled_for <= now() "
    "AND d.scheduled_for > now() - max_late AND d.attachments = '[]'::jsonb "
    "ORDER BY d.scheduled_for $$"
)
TELEGRAM_DUE_0023 = TELEGRAM_DUE.replace(
    "JOIN public.users u ON u.id = d.user_id "
    "AND (u.suspended_until IS NULL OR u.suspended_until <= now()) ",
    "",
)

FUNCTIONS = (
    ("admin_users(text, int, int)", ADMIN_USERS, True),
    ("admin_user(uuid)", ADMIN_USER, True),
    ("admin_target(uuid)", ADMIN_TARGET, False),
    ("admin_set_role(uuid, text)", ADMIN_SET_ROLE, True),
    ("admin_suspend(uuid, timestamptz)", ADMIN_SUSPEND, True),
    ("admin_delete_user(uuid)", ADMIN_DELETE_USER, True),
)


def upgrade() -> None:
    op.execute("ALTER TABLE users ADD COLUMN suspended_until timestamptz")
    op.execute(GUARD_SUSPENSION)
    op.execute(
        "CREATE TRIGGER users_guard_suspension BEFORE UPDATE ON users "
        "FOR EACH ROW EXECUTE FUNCTION users_guard_suspension()"
    )
    for name, sql, app_may_call in FUNCTIONS:
        op.execute(sql)
        op.execute(f"REVOKE ALL ON FUNCTION {name} FROM PUBLIC")
        if app_may_call:
            op.execute(GRANT_APP.format(name))
    op.execute(TELEGRAM_DUE)


def downgrade() -> None:
    op.execute(TELEGRAM_DUE_0023)
    for name, _, _ in reversed(FUNCTIONS):
        op.execute(f"DROP FUNCTION IF EXISTS {name}")
    op.execute("DROP TRIGGER IF EXISTS users_guard_suspension ON users")
    op.execute("DROP FUNCTION IF EXISTS users_guard_suspension()")
    op.execute("ALTER TABLE users DROP COLUMN IF EXISTS suspended_until")
