import { useId, useLayoutEffect, useRef, useState } from 'react'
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
import { starterLabel, startersFor } from '../../lib/starters'
import { chip, field, ghost, primary } from '../../lib/ui'
import { Wordmark } from '../../components/Logo'
import { Button } from '../../components/ui/button'
import { Chip } from '../../components/ui/chip'
import { Tooltip } from '../../components/ui/tooltip'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { useElapsed } from '../../lib/useElapsed'
import { WHERE } from '../Home/homeContent'
import { savedPlatforms, savePlatforms } from '../../lib/platformChoice'
import { useScrollFade } from '../../lib/useScrollFade'
import { MORE_QUICK, QUICK } from '../../lib/quickChanges'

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
  // A draft the guest changed: writing again would replace it, so ask first (F6).
  const [changed, setChanged] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const request = useRef(0)
  // What's in the box now: a draft that lands later is saved beside it, not the old text.
  const typed = useRef(topic)
  const write = useGuestWrite()
  const boxId = useId()
  const ideasFade = useScrollFade<HTMLDivElement>()
  const empty = !topic.trim()
  const writing = write.isPending
  const started = writing || drafts.length > 0

  // The drafts as they are now, for an answer that lands while a card is being changed.
  const current = useRef(drafts)
  function keep(next: GuestDraft[]) {
    current.current = next
    setDrafts(next)
    saveGuest({ topic: typed.current, drafts: next })
  }

  /** The box is saved as you type, so text you delete stays deleted after a refresh. */
  function type(text: string) {
    setTopic(text)
    typed.current = text
    saveGuest({ topic: text, drafts })
  }

  function generate(sure = false) {
    if (empty || !platforms.length || writing) return
    if (changed && !sure) return setConfirming(true)
    setConfirming(false)
    savePlatforms(platforms) // a new account starts with the apps they tried (7 Dec 2026)
    send({ topic: topic.trim(), platforms })
  }

  /**
   * One request per platform, all at once (F4): each draft shows as soon as it lands, in the
   * order the platforms were picked, while the others still write. `adding` keeps the drafts
   * already there (a retry of the platforms that failed); otherwise the new drafts replace
   * the old ones once the first lands, and the old ones stay if none does. A stopped request
   * may still finish on the server: its answer is dropped.
   */
  function send(input: GuestWriteInput, adding = false) {
    const run = ++request.current
    // Drafts from other platforms (a retry) keep their place first; this run's follow the
    // order the platforms were picked, whatever order they land in.
    const order = (d: GuestDraft) => input.platforms.indexOf(d.platform)
    let first = true
    setAsked(input.platforms)
    write.mutate({
      input,
      onPart: (part) => {
        if (run !== request.current) return
        const done = [
          ...part.drafts.map((d) => d.platform),
          ...part.failures.map((f) => f.platform),
        ]
        setAsked((left) => left.filter((p) => !done.includes(p)))
        if (!part.drafts.length) return
        // The first draft to land replaces the old ones, so nothing changed is left; a change
        // made to it before the next one lands still counts (F6 asks before writing again).
        const fresh = first && !adding
        first = false
        if (fresh) setChanged(false)
        keep(
          [...(fresh ? [] : current.current), ...part.drafts].sort((a, b) => order(a) - order(b)),
        )
      },
    })
  }

  /** Try again: the same request, or only the platforms that failed in the last answer. */
  function retry() {
    const last = write.variables?.input
    if (!last || writing) return
    const failed = write.data?.failures.map((f) => f.platform) ?? []
    if (failed.length) send({ ...last, platforms: failed }, true)
    else send(last)
  }

  /** Stop waiting: the text and any draft that already landed stay; late answers are ignored. */
  function stop() {
    request.current++
    write.reset()
  }

  function writeIdea(starter: 'quote' | 'fact') {
    if (!platforms.length || writing) return
    savePlatforms(platforms)
    send({ starter, platforms })
  }

  // Until there are drafts the question sits mid-screen (owner, 11 Dec 2026); when writing
  // starts it moves to the top. Measure where it was, then glide from there (F24).
  const lastTop = useRef<number | null>(null)
  useLayoutEffect(() => {
    const el = heading.current?.parentElement
    if (!el) return
    const top = el.getBoundingClientRect().top
    const from = lastTop.current
    lastTop.current = top
    const reduced = matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (from === null || from === top || reduced || typeof el.animate !== 'function') return
    el.animate([{ transform: `translateY(${from - top}px)` }, { transform: 'none' }], {
      duration: 320,
      easing: 'cubic-bezier(0.2, 0, 0, 1)',
    })
  }, [started])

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
        <div>
          <span aria-hidden="true" className="flex items-center">
            <span className="h-px w-12 bg-thread" />
            <span className="size-2 rounded-full bg-thread" />
          </span>
          <h1
            ref={heading}
            className="mt-6 font-display text-headline leading-[1.05] font-medium tracking-[-0.02em] text-balance"
          >
            What did you do today?
          </h1>
          <p className="mt-3 text-lg text-pretty text-muted">
            One line becomes a draft for X, LinkedIn and Telegram. No account needed, nothing saved
            on our server.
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
              sendLabel={
                platforms.length > 1 ? `Write ${platforms.length} drafts` : 'Write a draft'
              }
              platforms={{ value: platforms, onChange: setPlatforms }}
              rows={2}
              menu="below"
            />
          </div>
        </div>
        <ConfirmDialog
          open={confirming}
          onOpenChange={setConfirming}
          title="Replace your drafts?"
          description="You changed a draft below. Writing again replaces all of them with new ones."
          confirm="Write new drafts"
          keep="Keep my drafts"
          onConfirm={() => generate(true)}
        />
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
            {/* A hairline, not an icon, parts "fill the box" from "write a post now". */}
            <span aria-hidden="true" className="mx-1 h-5 w-px flex-none self-center bg-line" />
            {(['quote', 'fact'] as const).map((s) => (
              <button
                key={s}
                type="button"
                disabled={writing || !platforms.length}
                onClick={() => writeIdea(s)}
                className={cn(chip, 'flex-none')}
              >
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
                i === all.length - 1 && all.some((x) => x.code !== 'guest_limit')
                  ? retry
                  : undefined
              }
            >
              {LABEL[f.platform]}: {f.message}
            </ErrorNote>
          ))}
        {started && (
          <div className="mt-8 flex flex-col gap-4">
            {/* One Stop (the composer's) and one status line for the whole request (F3, F5, F28). */}
            {writing && asked.length > 0 && <Waiting platforms={asked} />}
            {drafts.map((d, i) => (
              <GuestCard
                key={d.platform}
                draft={d}
                lead={i === 0}
                onChange={(next) => {
                  setChanged(true)
                  keep(drafts.map((x, j) => (j === i ? next : x)))
                }}
              />
            ))}
            {/* Still writing: one quiet card per platform, under the drafts that landed. */}
            {writing && asked.map((p) => <WritingCard key={p} platform={p} quiet />)}
          </div>
        )}
      </main>
      <footer className="mx-auto max-w-2xl px-4 pb-8 text-center text-sm text-muted md:px-6">
        <BuiltBy />
      </footer>
    </div>
  )
}

/**
 * What a guest is waiting for, said once and truthfully: a guest request isn't kept if they
 * leave, so it never says "you can leave this page" (F2).
 */
function Waiting({ platforms }: { platforms: Platform[] }) {
  const seconds = useElapsed(true)
  const names = platforms.map((p) => LABEL[p])
  const list =
    names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : (names[0] ?? '')
  return (
    <p role="status" className="text-sm text-muted">
      {seconds >= 20
        ? 'Still writing. Keep this tab open: it usually takes under a minute.'
        : `Writing your ${list} ${names.length > 1 ? 'drafts' : 'draft'}…`}
    </p>
  )
}

function GuestCard({
  draft,
  lead,
  onChange,
}: {
  draft: GuestDraft
  /** The first card carries the page's one filled Approve; the rest are outlined (F7). */
  lead: boolean
  onChange: (d: GuestDraft) => void
}) {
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
      className="rounded-panel border border-line bg-surface p-4"
    >
      <header className="flex flex-wrap items-center gap-2 text-sm">
        <PlatformMark platform={draft.platform} className="size-5" />
        <span className="sr-only">{LABEL[draft.platform]}</span>
        <span className="text-xs font-semibold text-thread">AI draft</span>
        {/* Says what a guest is judging (7 Dec 2026): not their voice yet. */}
        <Tooltip content="Voxlace hasn't read your posts yet, so this is its plain default style.">
          <span
            tabIndex={0}
            className="cursor-help rounded-full border border-line px-2 py-0.5 text-xs text-muted"
          >
            General style
          </span>
        </Tooltip>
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
        {[...QUICK, ...MORE_QUICK].map((q) => (
          <Chip key={q} disabled={revise.isPending} onClick={() => change(q)}>
            {q}
          </Chip>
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
          className={cn(field, 'w-auto min-w-0 flex-1')}
        />
        <Button type="submit" className="flex-none" disabled={!ask.trim() || revise.isPending}>
          {revise.isPending ? 'Changing…' : 'Change'}
        </Button>
      </form>
      {question && <p className="mt-2 text-sm">{question}</p>}
      {revise.error && (
        <ErrorNote className="mt-2" onRetry={retryIf(revise.error, retryChange)}>
          {revise.error.message}
        </ErrorNote>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3">
        <Button onClick={() => void copy()}>{copied ? 'Copied' : 'Copy text'}</Button>
        {/* "You approve every post" taught where it happens (7 Dec 2026): a real Approve that
            first says what approving does on this app, then asks for the account. */}
        <Button
          variant={lead ? 'primary' : 'secondary'}
          aria-expanded={approving}
          aria-controls={approveId}
          onClick={() => setApproving((v) => !v)}
        >
          Approve
        </Button>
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
