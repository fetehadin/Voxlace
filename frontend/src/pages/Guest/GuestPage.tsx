import { useId, useRef, useState } from 'react'
import { ErrorNote } from '../../components/ErrorNote'
import { Link } from 'react-router'
import { BuiltBy } from '../../components/BuiltBy'
import {
  useGuestRevise,
  useGuestWrite,
  type GuestDraft,
  type GuestWriteInput,
} from '../../api/guest'
import type { Platform } from '../../api/types'
import { LengthCounter } from '../../components/LengthCounter'
import { PlatformMark } from '../../components/PlatformMark'
import { cn } from '../../lib/utils'
import { loadGuest, saveGuest } from '../../lib/guest'
import { LABEL, RULES } from '../../lib/platforms'
import { Composer } from '../../components/Composer'
import { ApiError, retryIf } from '../../api/client'
import { WritingCard } from '../Chat/AiStatus'
import { Icon } from '../../components/Icon'
import { starterLabel, startersFor } from '../../lib/starters'
import { chip, primary } from '../../lib/ui'
import { Wordmark } from '../../components/Logo'
import { ghost } from '../../lib/ui'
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
  const [asked, setAsked] = useState<Platform[]>([])
  const request = useRef(0)
  // What's in the box now: a draft that lands later is saved beside it, not the old text.
  const typed = useRef(topic)
  const write = useGuestWrite()
  const boxId = useId()
  const ideasFade = useScrollFade<HTMLDivElement>()
  const empty = !topic.trim()
  const writing = write.isPending
  const started = writing || drafts.length > 0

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
    savePlatforms(platforms) // a new account starts with the apps they tried (7 Dec 2026)
    send({ topic: topic.trim(), platforms })
  }

  /**
   * One request; `adding` keeps the drafts already there (a retry of the platforms that
   * failed). A stopped request may still finish on the server: its answer is dropped.
   */
  function send(input: GuestWriteInput, adding = false) {
    const run = ++request.current
    const before = drafts
    setAsked(input.platforms)
    write.mutate(input, {
      onSuccess: (r) =>
        run === request.current && keep(adding ? [...before, ...r.drafts] : r.drafts),
    })
  }

  /** Try again: the same request, or only the platforms that failed in the last answer. */
  function retry() {
    const last = write.variables
    if (!last || writing) return
    const failed = write.data?.failures.map((f) => f.platform) ?? []
    if (failed.length) send({ ...last, platforms: failed }, true)
    else send(last)
  }

  /** Stop waiting: the text stays in the box; a late answer is ignored. */
  function stop() {
    request.current++
    write.reset()
  }

  function writeIdea(starter: 'quote' | 'fact') {
    if (!platforms.length || writing) return
    savePlatforms(platforms)
    send({ starter, platforms })
  }

  function pickStarter(s: string) {
    type(s)
    document.getElementById(boxId)?.focus()
  }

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
      {/* Landing-like (owner, 11 Dec 2026): until there are drafts, the question and the box sit
          in the middle of the screen, wider, with one row of ideas under it and nothing else.
          The thread's teal line and dot lead into the question, as on the homepage. */}
      <main
        className={cn(
          'mx-auto flex w-full max-w-2xl flex-col px-4 md:px-6',
          started ? 'pt-10 pb-6 md:pt-14' : 'min-h-[calc(100dvh-4.25rem)] justify-center py-10',
        )}
      >
        <span aria-hidden="true" className="flex items-center">
          <span className="h-px w-12 bg-thread" />
          <span className="size-2 rounded-full bg-thread" />
        </span>
        <h1 className="mt-6 font-display text-[clamp(2.2rem,5vw,3.25rem)] leading-[1.05] font-medium tracking-[-0.02em] text-balance">
          What did you do today?
        </h1>
        <p className="mt-3 text-lg text-pretty text-muted">
          One line becomes a draft for X, LinkedIn and Telegram. No account needed, nothing saved on
          our server.
        </p>

        <label htmlFor={boxId} className="sr-only">
          What did you do today?
        </label>
        <div className="mt-8">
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
        </div>
        {/* One row of ideas: three starters, then a quote or a fact written in one tap (FR-61).
            On phones it's a row you swipe sideways. */}
        {empty && (
          <div
            ref={ideasFade}
            className="scroll-row -mx-4 mt-3 flex gap-2 px-4 pb-1 md:mx-0 md:flex-wrap md:px-0"
          >
            {startersFor(undefined).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => pickStarter(s)}
                className={cn(chip, 'flex-none')}
              >
                {starterLabel(s)}
              </button>
            ))}
            {(['quote', 'fact'] as const).map((s) => (
              <button
                key={s}
                type="button"
                disabled={writing || !platforms.length}
                onClick={() => writeIdea(s)}
                className={cn(chip, 'flex-none')}
              >
                <Icon name="sparkle" className="size-4 text-thread" />
                {s === 'quote' ? 'Quote' : 'Fact'}
                <span className="sr-only">: write an idea post</span>
              </button>
            ))}
          </div>
        )}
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
            <ErrorNote className="mt-3" onRetry={retryIf(write.error, retry)}>
              {write.error.message} Your text is still here.
            </ErrorNote>
          ))}
        {!writing &&
          write.data?.failures.map((f, i, all) => (
            <ErrorNote
              key={f.platform}
              className="mt-3"
              // One button for all of them, on the last: it retries every platform that failed.
              onRetry={
                i === all.length - 1 && all.some((x) => x.code === 'ai_unavailable')
                  ? retry
                  : undefined
              }
            >
              {LABEL[f.platform]}: {f.message}
            </ErrorNote>
          ))}
        {started && (
          <div className="mt-8 flex flex-col gap-4">
            {writing && asked.map((p) => <WritingCard key={p} platform={p} onStop={stop} />)}
            {drafts.map((d, i) => (
              <GuestCard
                key={`${d.platform}-${i}`}
                draft={d}
                onChange={(next) => keep(drafts.map((x, j) => (j === i ? next : x)))}
              />
            ))}
          </div>
        )}
      </main>
      <footer className="mx-auto max-w-2xl px-4 pb-8 text-center text-sm text-muted md:px-6">
        <BuiltBy />
      </footer>
    </div>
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

  const retryChange = () => revise.variables && change(revise.variables.instruction)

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
      {revise.error && (
        <ErrorNote className="mt-2" onRetry={retryIf(revise.error, retryChange)}>
          {revise.error.message}
        </ErrorNote>
      )}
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
