import type React from 'react'
// PROTOTYPE (throwaway): small pieces the three landing variants share.
import { Link } from 'react-router'
import { Wordmark } from '../../../components/Logo'
import { PlatformMark } from '../../../components/PlatformMark'
import type { Platform } from '../../../api/types'
import { FAQ, SIGNUP, TRY } from './content'

export const ctaPrimary =
  'inline-flex min-h-12 items-center justify-center rounded-full bg-primary px-6 text-md font-semibold text-on-primary shadow-float transition-transform hover:-translate-y-0.5'
export const ctaSecondary =
  'inline-flex min-h-12 items-center justify-center rounded-full border border-edge px-6 text-md font-semibold hover:bg-sunken'

export function Ctas({ className = '' }: { className?: string }) {
  return (
    <div className={`flex flex-wrap gap-3 ${className}`}>
      <Link to={TRY} className={ctaPrimary}>
        Try it free, no account
      </Link>
      <Link to={SIGNUP} state={{ mode: 'signup' }} className={ctaSecondary}>
        Create free account
      </Link>
    </div>
  )
}

export function Header({ className = '' }: { className?: string }) {
  return (
    <header
      className={`sticky top-0 z-30 border-b border-line bg-paper/80 backdrop-blur-md ${className}`}
    >
      <div className="mx-auto flex h-16 max-w-wide items-center gap-6 px-5">
        <Wordmark className="h-6 w-auto text-ink" />
        <nav className="hidden gap-5 text-sm text-muted md:flex">
          <a href="#how" className="hover:text-ink">
            How it works
          </a>
          <a href="#faq" className="hover:text-ink">
            FAQ
          </a>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link to="/login" className="rounded-full px-4 py-2 text-sm hover:bg-sunken">
            Log in
          </Link>
          <Link
            to={TRY}
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-primary"
          >
            Start free
          </Link>
        </div>
      </div>
    </header>
  )
}

const NAME: Record<Platform, string> = { x: 'X', linkedin: 'LinkedIn', telegram: 'Telegram' }
const EDGE: Record<Platform, string> = {
  x: 'border-t-ink',
  linkedin: 'border-t-linkedin',
  telegram: 'border-t-telegram',
}

export function DraftCard({
  platform,
  text,
  className = '',
  style,
}: {
  platform: Platform
  text: string
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <div
      style={style}
      className={`rounded-panel border border-t-4 border-line bg-surface p-4 text-left shadow-float ${EDGE[platform]} ${className}`}
    >
      <div className="mb-2 flex items-center gap-2 text-xs text-muted">
        <PlatformMark platform={platform} className="size-4" />
        <span className="font-semibold text-ink">{NAME[platform]}</span>
        <span className="ml-auto rounded-full bg-thread/15 px-2 py-0.5 text-thread">
          in your voice
        </span>
      </div>
      <p className="text-sm leading-relaxed whitespace-pre-line">{text}</p>
    </div>
  )
}

export function Faq({ columns = false }: { columns?: boolean }) {
  return (
    <div className={columns ? 'grid gap-x-10 md:grid-cols-2' : ''}>
      {FAQ.map(([q, a]) => (
        <details key={q} className="group border-b border-line py-1">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 font-semibold">
            {q}
            <span className="grid size-7 flex-none place-items-center rounded-full bg-sunken text-muted transition-transform group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="pb-4 text-muted">{a}</p>
        </details>
      ))}
    </div>
  )
}

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-wide flex-wrap items-center gap-x-6 gap-y-3 px-5 py-8 text-sm text-muted">
        <Wordmark className="h-5 w-auto text-ink" />
        <span>Drafts in your voice. You approve every post.</span>
        <span className="ml-auto flex gap-4">
          <Link to="/privacy" className="hover:text-ink">
            Privacy
          </Link>
          <Link to="/terms" className="hover:text-ink">
            Terms
          </Link>
          <a href="mailto:voxlacesupport@gmail.com" className="hover:text-ink">
            Contact
          </a>
        </span>
      </div>
    </footer>
  )
}

/** The hero motion: types in, then each card rises in turn. Off with reduced motion. */
export const MOTION_CSS = `
@keyframes vx-rise { from { opacity: 0; transform: translateY(16px) } to { opacity: 1; transform: none } }
@keyframes vx-draw { from { stroke-dashoffset: 600 } to { stroke-dashoffset: 0 } }
@keyframes vx-type { from { clip-path: inset(0 100% 0 0) } to { clip-path: inset(0 0 0 0) } }
@keyframes vx-float { 0%,100% { transform: translateY(0) } 50% { transform: translateY(-6px) } }
.vx-rise { animation: vx-rise .7s cubic-bezier(.2,.7,.2,1) both }
.vx-draw { stroke-dasharray: 600; animation: vx-draw 1.4s ease-out both }
.vx-type { animation: vx-type 1.2s steps(40) both }
.vx-float { animation: vx-float 6s ease-in-out infinite }
@media (prefers-reduced-motion: reduce) { .vx-rise,.vx-draw,.vx-type,.vx-float { animation: none } }
`
