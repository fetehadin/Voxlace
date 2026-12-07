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
import { REPLAY, WHERE } from '../Home/homeContent'

/** Delay for one part of a card's picture, read by the homepage's `home-in` animation. */
const at = (seconds: number) => ({ '--at': `${seconds}s` }) as CSSProperties

const STEPS = [
  {
    title: 'Say what you did today',
    body: 'Write one line about your day. Voxlace drafts a post for X, LinkedIn and Telegram, each in its own format.',
    picture: <OneLine />,
  },
  {
    title: 'It learns your voice',
    body: 'Upload the export of your posts. The file is read once and deleted. Until then, drafts use a general style.',
    picture: <YourVoice />,
  },
  {
    title: 'You approve every post',
    body: 'Ask for changes in plain words, then approve it now or for a time. Nothing goes out until you do.',
    picture: <YouApprove />,
  },
]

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
  const last = step === STEPS.length - 1
  // Drafts written on /try move into the account right after this (AuthGate).
  const [fromGuest] = useState(() => Boolean(loadGuest()?.drafts.length))
  const card = STEPS[step]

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

  return (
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
          className="home-live min-h-[232px] rounded-panel border border-line bg-sidebar p-4 sm:p-6"
        >
          {card.picture}
        </div>

        <p className="mt-8 text-sm text-muted">
          {step + 1} of {STEPS.length}
        </p>
        <h1
          ref={heading}
          tabIndex={-1}
          className="mt-1 text-2xl font-semibold tracking-tight text-balance outline-none"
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
          <span className="ml-auto flex gap-1.5" aria-hidden="true">
            {STEPS.map((s, i) => (
              <span
                key={s.title}
                className={cn('size-1.5 rounded-full', i === step ? 'bg-ink' : 'bg-edge')}
              />
            ))}
          </span>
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
  )
}

/** Card 1: the homepage's check-in, then the first line of each app's draft. */
function OneLine() {
  return (
    <div className="text-sm">
      <p className="home-type ml-auto w-fit max-w-[85%] rounded-[20px] rounded-br-md bg-bubble px-4 py-2.5">
        {REPLAY.checkin}
      </p>
      <div className="mt-4 space-y-2">
        {PLATFORMS.map((p, i) => (
          <div
            key={p}
            className="home-in flex items-center gap-3 rounded-control border border-line bg-surface px-3 py-2.5"
            style={at(1.4 + i * 0.2)}
          >
            <PlatformMark platform={p} className="size-4 flex-none" />
            <span className="truncate">{REPLAY.drafts[p][0]}</span>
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
      <div className="flex items-center gap-3 rounded-control border border-line bg-surface px-3 py-2.5">
        <PlatformMark platform="x" className="size-4 flex-none" />
        <span className="truncate">{REPLAY.drafts.x[2]}</span>
        <span
          className="home-approve ml-auto flex-none rounded-full bg-thread px-3 py-1 text-xs font-semibold text-paper"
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
