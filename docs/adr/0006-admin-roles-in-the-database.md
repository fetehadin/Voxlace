# Admin roles are checked in the database

Decided 6 Dec 2026 (product owner). FR-57.

Voxlace needs an admin panel for the private beta: how many people use it, whether they come back, and whether the server is set up right. But every table is under row-level security, and the app's database role (`voxlace_app`) can only see the signed-in user's rows. An admin page has to count across everyone.

**Admins live in an `admins` table (`admin` or `super`) that the app role can't read or write. Every admin read goes through a SECURITY DEFINER database function that first checks the caller is in `admins`, and raises SQLSTATE 42501 for anyone else.** The API checks the role too (and answers 404), so there are two gates. This is the same design as Hidl's admin panel, moved from Supabase to our own Postgres.

## Why

A SECURITY DEFINER function runs with its owner's rights, so it can count across users even though the app role can't. Putting the admin check inside the function means a future endpoint that forgets `require_admin` still gets nothing. And the functions return numbers, never text, so even an admin can't read anyone's posts through them.

## Considered options

- **A second database role that bypasses RLS for admin pages:** simple to query, but any bug in an admin endpoint could read every user's posts. Rejected.
- **Admin flag in the token (Supabase metadata):** the check would live outside our database and a stale token could keep access after it was taken away. Rejected.
- **Admin checks in the API only:** one forgotten dependency leaks everything. Rejected.
- **SECURITY DEFINER functions that check the role first (chosen).**

## Consequences

- Migration 0027 adds `admins`, `admin_audit` (kept when accounts are deleted, emails copied in) and `usage_daily` (one row per person per UTC day; a normal user-owned table under RLS).
- The first super admin is made on the server with `python -m app.dev make-admin EMAIL --super`, as the table owner; it leaves an audit line from "server command".
- Every new admin view is a new function in a migration: more SQL to write, but each one says exactly what it exposes.
- Nobody may change their own role, so there is always a super admin. Suspending and deleting need a super admin, and an admin must lose admin access first.
- Migration 0028 adds `users.suspended_until`, which only the admin functions may change: a trigger refuses the change from the app role, so nobody lifts their own suspension. The Telegram sender skips suspended accounts.
