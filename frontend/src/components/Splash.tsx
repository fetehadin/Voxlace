import { isRouteErrorResponse, useRouteError } from 'react-router'
import { LogoMark } from './Logo'
import { primary, secondary } from '../lib/ui'

/**
 * The app opening (DESIGN.md §7, 29 Nov 2026): the Voxlace mark centred on the page, breathing
 * gently, with three dots under it. No text to read (screen readers hear "Opening Voxlace"),
 * unless the wait has a reason worth saying (`label`).
 * index.html draws the same markup before the app's code arrives, so nothing jumps.
 */
export function Splash({ label }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 grid place-items-center bg-paper text-ink"
    >
      <div className="flex flex-col items-center gap-6">
        <LogoMark className="size-12 motion-safe:animate-[breathe_1.8s_ease-in-out_infinite]" />
        <span aria-hidden="true" className="flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className="size-1.5 rounded-full bg-muted motion-safe:animate-[blink_1.2s_ease-in-out_infinite]"
              style={{ animationDelay: `${i * 160}ms` }}
            />
          ))}
        </span>
        {/* The plain opening says nothing on screen; a longer wait says what it's doing. */}
        {label ? (
          <p className="text-sm text-muted">{label}…</p>
        ) : (
          <span className="sr-only">Opening Voxlace</span>
        )}
      </div>
    </div>
  )
}

/**
 * Voxlace can't open (the server is down, the network dropped, or a page crashed): the same
 * centred frame, what happened in plain words, and Try again. Never a raw error on a blank page.
 */
export function AppError({ detail, missing = false }: { detail?: string; missing?: boolean }) {
  return (
    <div className="fixed inset-0 grid place-items-center bg-paper px-6 text-ink">
      <div role="alert" className="flex max-w-sm flex-col items-center text-center">
        <LogoMark className="size-12 text-muted" />
        <h1 className="mt-6 text-xl font-semibold tracking-tight">
          {missing ? 'This page doesn’t exist' : 'Voxlace can’t open right now'}
        </h1>
        <p className="mt-2 text-sm text-muted">
          {missing
            ? 'The link may be old or mistyped.'
            : `${detail ?? 'Something went wrong on our side or the connection dropped.'} Your drafts are safe.`}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {!missing && (
            <button type="button" onClick={() => window.location.reload()} className={primary}>
              Try again
            </button>
          )}
          <a href="/" className={missing ? primary : secondary} data-button>
            Go home
          </a>
        </div>
      </div>
    </div>
  )
}

/** For the router: a page that crashed or a link that leads nowhere. */
export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <AppError missing />
  return <AppError />
}
