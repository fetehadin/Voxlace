import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router'
import type { Session } from '@supabase/auth-js'
import { ApiError } from '../api/client'
import { useClaimGuest } from '../api/guest'
import { useMe } from '../api/me'
import { supabase } from '../lib/auth'
import { mayBeLoggedIn, servedHome } from '../lib/firstView'
import { clearGuest, loadGuest } from '../lib/guest'
import { useNeedsWelcome } from '../lib/welcome'
import { HomePage } from '../pages/Home/HomePage'
import { AppError, Splash } from './Splash'
import { InviteStep } from '../pages/Welcome/InviteStep'
import { PrivacyStep } from '../pages/Welcome/PrivacyStep'
import { SuspendedStep } from '../pages/Welcome/SuspendedStep'
import { isSuspended } from '../pages/Admin/format'
import { lazyPage } from '../lib/lazyPage'

// Trying it as a guest pulls in the draft cards; the homepage alone doesn't (audit P1-1).
const GuestPage = lazyPage(() => import('../pages/Guest/GuestPage'), 'GuestPage')

/**
 * The way in, in order: logged in (FR-27) → admitted (FR-28; open unless invite-only) → not
 * suspended (FR-57) → privacy notice accepted (FR-37) → the guest's drafts saved, if any (FR-47)
 * → How Voxlace works, once, for a new account (FR-50) → the app.
 * Logged out, the home page is guest mode; every other page asks to log in. Without
 * Supabase settings (local dev) there's no login step.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  // Undefined: still asking Supabase. With no saved login it's known at once: logged out.
  const [session, setSession] = useState<Session | null | undefined>(() =>
    supabase && mayBeLoggedIn() ? undefined : null,
  )

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const loggedIn = !supabase || Boolean(session)
  const me = useMe(loggedIn && session !== undefined)
  const { pathname } = useLocation()

  if (session === undefined || (loggedIn && me.isPending)) {
    return <Splash />
  }
  if (!loggedIn) {
    // Logged out: the homepage at /, trying it as a guest at /try (FR-50, FR-47), else log in.
    if (pathname === '/') return <HomePage still={servedHome} />
    if (pathname === '/try') return <GuestPage />
    return <Navigate to="/login" replace />
  }
  if (me.isError) {
    // The API wants a login but this app has no login settings: say exactly what to fix.
    const loginMissing = !supabase && 'code' in me.error && me.error.code === 'not_logged_in'
    return (
      <AppError
        detail={
          loginMissing
            ? "Login isn't set up in the app yet. Add SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY to the repo's settings file, then restart npm run dev."
            : me.error.message
        }
      />
    )
  }
  if (!me.data) return <Splash />
  if (!me.data.admitted) return <InviteStep email={me.data.email} />
  if (isSuspended(me.data.suspended_until))
    return (
      <SuspendedStep
        email={me.data.email}
        until={me.data.suspended_until}
        zone={me.data.timezone}
      />
    )
  if (!me.data.privacy_accepted) return <PrivacyStep />
  // The intro decides first, from the account as it was before any guest drafts move in: a
  // guest who signs up is new too, and their drafts open right after it (critique F1, 7 Dec).
  return (
    <IntroOnce>
      <ClaimGuest>{children}</ClaimGuest>
    </IntroOnce>
  )
}

/** A new account (no role, no chats) sees How Voxlace works once, before the app (§4.5). */
function IntroOnce({ children }: { children: ReactNode }) {
  const needs = useNeedsWelcome()
  const { pathname } = useLocation()
  if (needs === 'loading') return <Splash />
  if (needs && pathname !== '/welcome') return <Navigate to="/welcome" replace />
  return children
}

/**
 * Drafts written as a guest in this browser move into the account once, then open. Not during
 * How Voxlace works: they move in when it's done, so the intro isn't cut short.
 */
function ClaimGuest({ children }: { children: ReactNode }) {
  const claim = useClaimGuest()
  const navigate = useNavigate()
  const started = useRef(false)
  const hold = useLocation().pathname === '/welcome'
  const [pending, setPending] = useState(() => !hold && Boolean(loadGuest()?.drafts.length))

  useEffect(() => {
    const guest = loadGuest()
    if (hold || started.current || !guest?.drafts.length) return
    started.current = true
    claim.mutate(
      guest.drafts.map((d) => d.receipt),
      {
        onSuccess: (thread) => {
          clearGuest()
          navigate(`/chat/${thread.id}`, { replace: true })
        },
        onError: (err) => {
          // Changed or too old: they can never be saved, so drop them. Anything else (offline,
          // the server busy) keeps them for the next visit.
          if (err instanceof ApiError && err.code === 'invalid_receipt') clearGuest()
        },
        onSettled: () => setPending(false),
      },
    )
  }, [claim, navigate, hold])

  if (pending) return <Splash label="Saving the drafts you wrote as a guest" />
  return children
}
