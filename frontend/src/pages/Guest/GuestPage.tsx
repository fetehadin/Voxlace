import { useId, useRef, useState } from 'react'
import { ErrorNote } from '../../components/ErrorNote'
import { Link } from 'react-router'
import { BuiltBy } from '../../components/BuiltBy'
import { useGuestRevise, useGuestWrite, type GuestDraft } from '../../api/guest'
import type { Platform } from '../../api/types'
import { LengthCounter } from '../../components/LengthCounter'
import { PlatformMark } from '../../components/PlatformMark'
import { cn } from '../../lib/utils'
import { loadGuest, saveGuest } from '../../lib/guest'
import { LABEL, RULES } from '../../lib/platforms'
import { Composer } from '../../components/Composer'
import { ApiError } from '../../api/client'
import { WritingCard } from '../Chat/AiStatus'
import { Icon } from '../../components/Icon'
import { starterLabel, startersFor } from '../../lib/starters'
import { chip, primary } from '../../lib/ui'
import { Wordmark } from '../../components/Logo'
import { ghost } from '../../lib/ui'
import { exampleFor, ROLES, type Role } from './roles'
import { WHERE } from '../Home/homeContent'
import { savedPlatforms, savePlatforms } from '../../lib/platformChoice'
import { useScrollFade } from '../../lib/useScrollFade'

const QUICK = ['Shorter', 'Punchier', 'End with a question']

/**
 * /try, for logged-out visitors (the homepage's "Try it free", DESIGN.md §4.6).
 *
 * Trying Voxlace without an account (FR-47): write what you did, get a draft per platform,
 * ask for changes and copy the text. Nothing is stored on our server; the drafts stay in
 * this browser and move into the account at login. Approving, scheduling, importing your
 * posts and history ask you to log in.
 */
export function GuestPage() {
  const saved = loadGuest()
  const [topic, setTopic] = useState(saved?.topic ?? '')
  const [platforms, setPlatforms] = useState<Platform[]>(savedPlatforms)
  const [drafts, setDrafts] = useState<GuestDraft[]>(saved?.drafts ?? [])
  const [role, setRole] = useState<Role | null>(null)
  const [asked, setAsked] = useState<Platform[]>([])
  const request = useRef(0)
  // What's in the box now: a draft that lands later is saved beside it, not the old text.
  const typed = useRef(topic)
  const write = useGuestWrite()
  const boxId = useId()
  const startersFade = useScrollFade<HTMLDivElement>()
  const rolesFade = useScrollFade<HTMLDivElement>()
  const empty = !topic.trim()
  const writing = write.isPending

  function keep(next: GuestDraft[]) {
    setDrafts(next)
    saveGuest({ topic: typed.current, drafts: next })
  }

  /** The box is saved as you type, so text you delete stays deleted after a refresh. */
  function type(text: string) {
    setTopic(text)
    typed.current = text
    saveGuest({ topic: text, drafts })
  }

  function generate() {
    if (empty || !platforms.length || writing) return
    const run = ++request.current
    savePlatforms(platforms) // a new account starts with the apps they tried (7 Dec 2026)
    setAsked(platforms)
    write.mutate(
      { topic: topic.trim(), platforms },
      // A stopped request may still finish on the server: its answer is dropped (DESIGN §4.6).
      { onSuccess: (r) => run === request.current && keep(r.drafts) },
    )
  }

  /** Stop waiting: the text stays in the box; a late answer is ignored. */
  function stop() {
    request.current++
    write.reset()
  }

  function writeIdea(starter: 'quote' | 'fact') {
    if (!platforms.length || writing) return
    const run = ++request.current
    savePlatforms(platforms)
    setAsked(platforms)
    write.mutate(
      { starter, platforms },
      { onSuccess: (r) => run === request.current && keep(r.drafts) },
    )
  }

  function pickStarter(s: string) {
    type(s)
    document.getElementById(boxId)?.focus()
  }

  const example = exampleFor(role)

  return (
    <div data-world="paper" className="min-h-screen bg-paper text-ink">
      <header className="flex items-center justify-between border-b border-line bg-paper px-4 py-3 md:px-6">
        <Link to="/" aria-label="Voxlace home" className="text-ink">
          <Wordmark className="h-5 w-auto" />
        </Link>
        <nav className="flex items-center gap-1 text-sm">
          <Link to="/login" className={ghost}>
            Log in
          </Link>
          <Link to="/login" state={{ mode: 'signup' }} className={primary}>
            Create an account
          </Link>
        </nav>
      </header>
      <main className="mx-auto max-w-column px-4 pt-10 pb-6 md:px-6 md:pt-16">
        <h1 className="font-display text-[2rem] leading-tight font-medium tracking-[-0.01em] text-balance md:text-[2.5rem]">
          Try Voxlace
        </h1>
        <p className="mt-2 text-pretty text-muted">
          Say what you did today and get a draft for X, LinkedIn and Telegram.
        </p>

        {/* The box leads (7 Dec 2026): people rush, so what they came to do comes first. The
            role chips and the one-tap ideas fold into quiet lines under it. */}
        <label htmlFor={boxId} className="mt-6 mb-2 block font-semibold">
          What did you do today?
        </label>
        <Composer
          id={boxId}
          value={topic}
          onChange={type}
          onSubmit={generate}
          canSubmit={!empty && platforms.length > 0}
          busy={writing}
          onStop={stop}
          placeholder="What you made, fixed or learned…"
          maxLength={4000}
          sendLabel={platforms.length > 1 ? `Write ${platforms.length} drafts` : 'Write a draft'}
          platforms={{ value: platforms, onChange: setPlatforms }}
          rows={2}
          menu="below"
        />
        {/* Phones (beta feedback, 10 Dec 2026): the starters and the roles are one row each
            that you swipe sideways, like the idea buttons on New chat, instead of three
            wrapped lines of chips under the box. Wider screens still wrap. */}
        {empty && (
          <>
            <div
              ref={startersFade}
              className="scroll-row -mx-4 mt-3 flex gap-2 px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
            >
              {startersFor(role ?? undefined).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => pickStarter(s)}
                  className={cn(chip, 'flex-none')}
                >
                  {starterLabel(s)}
                </button>
              ))}
            </div>
            <div
              ref={rolesFade}
              role="group"
              aria-label="I am a"
              className="scroll-row -mx-4 mt-3 flex items-center gap-1 px-4 text-sm md:mx-0 md:flex-wrap md:px-0"
            >
              <span className="mr-1 flex-none text-muted">Ideas for a</span>
              {ROLES.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  aria-pressed={role === r.id}
                  onClick={() => setRole(role === r.id ? null : r.id)}
                  className={cn(
                    'min-h-8 flex-none rounded-full px-2.5 text-muted hover:bg-sunken hover:text-ink',
                    role === r.id && 'bg-sunken font-semibold text-ink',
                  )}
                >
                  {r.label}
                </button>
              ))}
            </div>
            {/* FR-61: guests get a life quote or a general fact, written in one tap. */}
            <div className="mt-1 flex flex-wrap items-center gap-x-1 gap-y-1 text-sm">
              <span className="mr-1 text-muted">Nothing today? One tap:</span>
              {(['quote', 'fact'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={writing || !platforms.length}
                  onClick={() => writeIdea(s)}
                  className="inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 text-ink hover:bg-sunken disabled:opacity-40"
                >
                  <Icon name="sparkle" className="size-4 text-thread" />
                  {s === 'quote' ? 'Quote' : 'Fact'}
                  <span className="sr-only">: write an idea post</span>
                </button>
              ))}
            </div>
          </>
        )}
        <p className="mt-3 text-sm text-pretty text-muted">
          No account needed. Nothing you write is saved on our server.
        </p>
        {write.error &&
          (write.error instanceof ApiError && write.error.code === 'guest_limit' ? (
            <p role="status" className="mt-3 text-sm text-muted">
              You've used today's free guest drafts. Come back tomorrow, or{' '}
              <Link
                to="/login"
                state={{ mode: 'signup' }}
                className="text-thread underline underline-offset-4"
              >
                create a free account
              </Link>{' '}
              to keep going. Your text is still here.
            </p>
          ) : (
            <ErrorNote className="mt-3">{write.error.message} Your text is still here.</ErrorNote>
          ))}
        {write.data?.failures.map((f) => (
          <p key={f.platform} role="alert" className="mt-3 text-sm text-danger">
            {LABEL[f.platform]}: {f.message}
          </p>
        ))}
        <div className="mt-8 flex flex-col gap-4">
          {writing && asked.map((p) => <WritingCard key={p} platform={p} onStop={stop} />)}
          {drafts.length === 0 && !writing && <ExampleCard text={example.draft} />}
          {drafts.map((d, i) => (
            <GuestCard
              key={`${d.platform}-${i}`}
              draft={d}
              onChange={(next) => keep(drafts.map((x, j) => (j === i ? next : x)))}
            />
          ))}
        </div>

        <p className="mt-12 border-t border-line pt-6 text-sm text-muted">
          <BuiltBy />
        </p>
      </main>
    </div>
  )
}

/** A made-up draft for the chosen role, shown until the visitor has real ones (FR-50). */
function ExampleCard({ text }: { text: string }) {
  return (
    <article aria-label="Example draft" className="rounded-panel border border-line bg-surface p-4">
      <header className="flex items-center gap-2 text-sm">
        <PlatformMark platform="x" />
        <span className="font-semibold">Example</span>
        <span className="text-muted">· what an X draft looks like</span>
      </header>
      <p className="mt-3 text-md leading-writing whitespace-pre-wrap text-muted">{text}</p>
    </article>
  )
}

function GuestCard({ draft, onChange }: { draft: GuestDraft; onChange: (d: GuestDraft) => void }) {
  const revise = useGuestRevise()
  const [ask, setAsk] = useState('')
  const [question, setQuestion] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [approving, setApproving] = useState(false)
  const askId = useId()
  const approveId = useId()

  function change(instruction: string) {
    if (!instruction.trim() || revise.isPending) return
    setQuestion(null)
    revise.mutate(
      { receipt: draft.receipt, instruction: instruction.trim() },
      {
        onSuccess: (r) => {
          if (r.draft) {
            onChange(r.draft)
            setAsk('')
          } else setQuestion(r.question)
        },
      },
    )
  }

  async function copy() {
    await navigator.clipboard.writeText(draft.text)
    setCopied(true)
  }

  return (
    <article
      aria-label={`${LABEL[draft.platform]} draft`}
      className="rounded-panel border border-edge bg-surface p-4"
    >
      <header className="flex flex-wrap items-center gap-2 text-sm">
        <PlatformMark platform={draft.platform} className="size-5" />
        <span className="sr-only">{LABEL[draft.platform]}</span>
        <span className="text-xs font-semibold text-thread">AI draft</span>
        {/* Says what a guest is judging (7 Dec 2026): not their voice yet. */}
        <span className="rounded-full border border-line px-2 py-0.5 text-xs text-muted">
          General style
        </span>
        <span className="ml-auto">
          <LengthCounter
            text={draft.text}
            rule={RULES[draft.platform]}
            limit={draft.length.limit}
          />
        </span>
      </header>
      <p className="mt-3 text-md leading-writing whitespace-pre-wrap">{draft.text}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {QUICK.map((q) => (
          <button
            key={q}
            type="button"
            disabled={revise.isPending}
            onClick={() => change(q)}
            className="min-h-9 rounded-full border border-edge px-3 text-sm hover:bg-sunken disabled:opacity-50"
          >
            {q}
          </button>
        ))}
      </div>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          change(ask)
        }}
      >
        <label htmlFor={askId} className="sr-only">
          Ask for a change to the {LABEL[draft.platform]} draft
        </label>
        <input
          id={askId}
          value={ask}
          onChange={(e) => setAsk(e.target.value)}
          placeholder="Ask for a change…"
          className="min-h-10 flex-1 rounded-control border border-edge bg-surface px-3 text-sm"
        />
        <button
          type="submit"
          disabled={!ask.trim() || revise.isPending}
          className="min-h-10 rounded-full border border-edge px-4 text-sm hover:bg-sunken disabled:opacity-50"
        >
          {revise.isPending ? 'Changing…' : 'Change'}
        </button>
      </form>
      {question && <p className="mt-2 text-sm">{question}</p>}
      {revise.error && <ErrorNote className="mt-2">{revise.error.message}</ErrorNote>}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <button
          type="button"
          onClick={() => void copy()}
          className="min-h-10 rounded-full border border-edge px-4 text-sm hover:bg-sunken"
        >
          {copied ? 'Copied' : 'Copy text'}
        </button>
        {/* "You approve every post" taught where it happens (7 Dec 2026): a real Approve that
            first says what approving does on this app, then asks for the account. */}
        <button
          type="button"
          aria-expanded={approving}
          aria-controls={approveId}
          onClick={() => setApproving((v) => !v)}
          className={primary}
        >
          Approve
        </button>
      </div>
      {approving && (
        <div id={approveId} className="mt-3 rounded-panel border border-line p-4 text-sm">
          <p>
            <span className="font-semibold">When you approve:</span> {WHERE[draft.platform]}
          </p>
          <p className="mt-1 text-muted">
            Nothing posts until you approve it, now or at a time you pick.
          </p>
          <Link
            to="/login"
            state={{ mode: 'signup' }}
            className={cn(primary, 'mt-3 w-full sm:w-auto')}
          >
            Create a free account to approve
          </Link>
          <p className="mt-2 text-xs text-muted">This draft comes with you.</p>
        </div>
      )}
      <p className="mt-3 text-xs text-muted">
        Not your voice yet.{' '}
        <Link
          to="/login"
          state={{ mode: 'signup' }}
          className="text-thread underline underline-offset-4"
        >
          It sounds like you once you import your posts
        </Link>
        .
      </p>
    </article>
  )
}
