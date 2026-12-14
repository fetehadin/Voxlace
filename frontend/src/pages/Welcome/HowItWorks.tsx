import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router'
import { useMe } from '../../api/me'
import { Icon } from '../../components/Icon'
import { Wordmark } from '../../components/Logo'
import { PlatformMark } from '../../components/PlatformMark'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { primary, secondary } from '../../lib/ui'
import { cn } from '../../lib/utils'
import { loadGuest } from '../../lib/guest'
import { markWelcomed } from '../../lib/welcome'
import { REPLAY, STEPS, WHERE } from '../Home/homeContent'

/** Delay for one part of a card's picture, read by the homepage's `home-in` animation. */
const at = (seconds: number) => ({ '--at': `${seconds}s` }) as CSSProperties

// The homepage's three steps, each with its picture: one wording for both (critique F4).
const PICTURES = [<OneLine key="one" />, <YourVoice key="voice" />, <YouApprove key="approve" />]
const CARDS = STEPS.map((s, i) => ({ ...s, picture: PICTURES[i] }))

/**
 * How Voxlace works (DESIGN.md §4.5, FR-50, 7 Dec 2026): three cards, shown once to a new
 * account after the privacy step, and again from Profile → Account. People skip the homepage,
 * so the three ideas (one line → a draft per app, your voice from your posts, nothing posts
 * without approval) reach them here. Skip is always one tap away.
 */
export function HowItWorks() {
  const [step, setStep] = useState(0)
  const id = useMe().data?.id
  const navigate = useNavigate()
  const heading = useRef<HTMLHeadingElement>(null)
  const last = step === CARDS.length - 1
  // Drafts written on /try move into the account right after this (AuthGate).
  const [fromGuest] = useState(() => Boolean(loadGuest()?.drafts.length))
  const card = CARDS[step]

  // Move focus to the new card's title, so a screen reader reads it (not on first load).
  const moved = useRef(false)
  useEffect(() => {
    if (moved.current) heading.current?.focus()
    moved.current = true
  }, [step])

  function finish(to: string) {
    if (id) markWelcomed(id)
    navigate(to, { replace: true })
  }

  // → and ← move between cards, Esc skips (critique F19).
  const keys = useRef({ step, finish })
  keys.current = { step, finish }
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const now = keys.current.step
      if (e.key === 'ArrowRight' && now < CARDS.length - 1) setStep(now + 1)
      else if (e.key === 'ArrowLeft' && now > 0) setStep(now - 1)
      else if (e.key === 'Escape') keys.current.finish('/')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  return (
    <div data-world="paper" className="min-h-dvh bg-paper text-ink">
      <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col px-4 py-6">
        <div className="flex items-center justify-between">
          <Wordmark className="h-5 w-auto text-ink" />
          <button
            type="button"
            onClick={() => finish('/')}
            className="min-h-10 px-2 text-sm text-muted hover:text-ink"
          >
            Skip
          </button>
        </div>

        <div className="flex flex-1 flex-col justify-center py-8">
          <div
            key={step}
            aria-hidden="true"
            className="home-live min-h-[232px] rounded-panel border border-line bg-paper p-4 sm:p-6"
          >
            {card.picture}
          </div>

          {/* Where you are, as the homepage's thread: a dot per card, the line filled up to here. */}
          <div className="mt-8 flex items-center gap-3">
            <span aria-hidden="true" className="flex items-center">
              {CARDS.map((c, i) => (
                <span key={c.title} className="flex items-center">
                  {i > 0 && (
                    <span className={cn('h-px w-6', i <= step ? 'bg-thread' : 'bg-line')} />
                  )}
                  <span
                    className={cn(
                      'size-2.5 rounded-full border-[1.5px]',
                      i <= step ? 'border-thread' : 'border-edge',
                      i === step ? 'bg-thread' : 'bg-paper',
                    )}
                  />
                </span>
              ))}
            </span>
            <span className="text-sm text-muted">
              {step + 1} of {CARDS.length}
            </span>
          </div>
          <h1
            ref={heading}
            tabIndex={-1}
            className="mt-3 font-display text-display leading-tight font-medium tracking-[-0.01em] text-balance outline-none"
          >
            {card.title}
          </h1>
          <p className="mt-2 text-pretty text-muted">{card.body}</p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {last ? (
              <>
                <button type="button" className={primary} onClick={() => finish('/')}>
                  {fromGuest ? 'Open my drafts' : 'Write my first post'}
                </button>
                {/* A guest's drafts open next, wherever the app goes; so no second road for them. */}
                {!fromGuest && (
                  <button type="button" className={secondary} onClick={() => finish('/import')}>
                    Import my posts first
                  </button>
                )}
              </>
            ) : (
              <button type="button" className={primary} onClick={() => setStep(step + 1)}>
                Next
              </button>
            )}
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="min-h-10 px-2 text-sm text-muted hover:text-ink"
              >
                Back
              </button>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-muted">
          You can see this again in{' '}
          <Link to="/profile?tab=account" className="underline underline-offset-4 hover:text-ink">
            Profile
          </Link>
          .
        </p>
      </main>
    </div>
  )
}

/** How each app's draft opens: a short Telegram greeting needs its next line to say anything. */
const OPENING = {
  x: REPLAY.drafts.x[0],
  linkedin: REPLAY.drafts.linkedin[0],
  telegram: `${REPLAY.drafts.telegram[0]} ${REPLAY.drafts.telegram[1]}`,
}

/** Card 1: the homepage's check-in, then how each app's draft opens. */
function OneLine() {
  return (
    <div className="text-sm">
      <p className="home-type ml-auto w-fit max-w-[85%] rounded-bubble rounded-br-md bg-bubble px-4 py-2.5">
        {REPLAY.checkin}
      </p>
      <div className="mt-4 space-y-2">
        {PLATFORMS.map((p, i) => (
          <div
            key={p}
            className="home-in flex items-start gap-3 rounded-control border border-line bg-surface px-3 py-2.5"
            style={at(1.4 + i * 0.2)}
          >
            <PlatformMark platform={p} className="mt-0.5 size-4 flex-none" />
            {/* Each app's opening in whole sentences, never cut with "…" (critique F16). */}
            <span className="text-pretty">{OPENING[p]}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

/** Card 2: the export file goes in once; the draft's label turns from General style to yours. */
function YourVoice() {
  return (
    <div className="text-sm">
      <div className="flex items-center gap-3 rounded-control border border-dashed border-edge bg-surface px-3 py-2.5">
        <Icon name="file" className="size-4 flex-none text-muted" />
        <span className="truncate">Your export file</span>
        <span className="ml-auto flex-none text-xs text-muted">read once, deleted</span>
      </div>
      <div className="mt-4 grid gap-2 sm:grid-cols-2">
        <MiniDraft label="General style" text={GENERAL} muted delay={0.3} />
        <MiniDraft label="Your voice" text={REPLAY.drafts.x[0]} delay={0.8} />
      </div>
    </div>
  )
}

/** The same day in a plain, general style: what a draft sounds like before an import. */
const GENERAL = 'Today I resolved an issue that caused users to be logged out after one minute.'

function MiniDraft({
  label,
  text,
  muted,
  delay,
}: {
  label: string
  text: string
  muted?: boolean
  delay: number
}) {
  return (
    <div className="home-in rounded-control border border-line bg-surface p-3" style={at(delay)}>
      <span
        className={cn(
          'rounded-full px-2 py-0.5 text-xs',
          muted ? 'bg-sunken text-muted' : 'bg-thread font-semibold text-paper',
        )}
      >
        {label}
      </span>
      <p className={cn('mt-2 line-clamp-2', muted && 'text-muted')}>{text}</p>
    </div>
  )
}

/** Card 3: the X draft approved for a time, and where each app's post goes. */
function YouApprove() {
  return (
    <div className="text-sm">
      <div className="rounded-control border border-line bg-surface px-3 py-2.5">
        <div className="flex items-start gap-3">
          <PlatformMark platform="x" className="mt-0.5 size-4 flex-none" />
          <span className="whitespace-pre-line">{REPLAY.drafts.x.join('\n')}</span>
        </div>
        {/* Its own line under the whole draft, so the post reads in full (critique F16). */}
        <span
          className="home-approve mt-2.5 inline-block rounded-full bg-thread px-3 py-1 text-xs font-semibold text-paper"
          style={at(0.5)}
        >
          Approved for Tue 09:00
        </span>
      </div>
      <ul className="mt-4 space-y-2.5">
        {PLATFORMS.map((p, i) => (
          <li key={p} className="home-in flex gap-3" style={at(1 + i * 0.2)}>
            <PlatformMark platform={p} className="mt-0.5 size-4 flex-none" />
            <span className="text-muted">
              <span className="sr-only">{LABEL[p]}: </span>
              {WHERE[p]}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
