import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { ErrorNote } from '../../components/ErrorNote'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { activeKey, useAIKeys } from '../../api/aiKeys'
import { useZone } from '../../api/me'
import { useDeleteCheckin, usePatchCheckin } from '../../api/checkins'
import { useQueryClient } from '@tanstack/react-query'
import { attachWaiting, useDraftAttachments } from '../../api/attachments'
import { ApiError } from '../../api/client'
import { usePatchAnyDraft, useReviseAnyDraft } from '../../api/drafts'
import { githubDayText, useGitHubRecent } from '../../api/github'
import { useGenerateInThread, useThread } from '../../api/threads'
import { joinNames, sameReason } from '../../lib/failures'
import type {
  DraftRow,
  GenerateFailure,
  GenerateNotice,
  Platform,
  Thread,
  ThreadCard,
  ThreadMessage,
} from '../../api/types'
import { AddKeyNudge } from '../../components/AddKeyNudge'
import { type Command, Composer, PlatformChips } from '../../components/Composer'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Icon } from '../../components/Icon'
import { PlatformMark } from '../../components/PlatformMark'
import { VoiceSetup } from '../../components/VoiceSetup'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/ui/tabs'
import { Tooltip } from '../../components/ui/tooltip'
import { savedPlatforms, savePlatforms } from '../../lib/platformChoice'
import { drop } from '../../lib/attachments'
import { usePickedFiles } from '../../lib/usePickedFiles'
import { LABEL, PLATFORMS, STATUS_LABEL } from '../../lib/platforms'
import { formatDay, formatShort } from '../../lib/time'
import { useMedia } from '../../lib/useMedia'
import { Button } from '../../components/ui/button'
import { Chip } from '../../components/ui/chip'
import { ghost, iconButton } from '../../lib/ui'
import { cn } from '../../lib/utils'
import { ManualFallback, WritingCard } from './AiStatus'
import { AGAIN, DraftCard, FoldedCard, noteText } from './DraftCard'
import { MORE_QUICK, QUICK } from '../../lib/quickChanges'
import { useScrollFade } from '../../lib/useScrollFade'

/**
 * A chat's drafts for one platform, oldest first: a check-in edited after the first drafts
 * makes a second one (FR-6), and "Draft 1 of 2" counts in this order (audit P2-3).
 */
function samePlatform(drafts: DraftRow[], platform: Platform): DraftRow[] {
  return drafts
    .filter((d) => d.platform === platform)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
}

/**
 * " 2 · Tue 14:05" when the chat has more than one draft for this platform, so History, the
 * switcher and "Replying to" name a draft the same way; "" when there's only one. Numbered
 * over all the chat's drafts (discarded too), so a number never moves to another draft; the
 * number tells apart two drafts written in the same minute.
 */
function draftTag(draft: DraftRow, all: DraftRow[], zone?: string): string {
  const same = samePlatform(all, draft.platform)
  if (same.length < 2) return ''
  const n = same.findIndex((d) => d.id === draft.id) + 1
  return ` ${n} · ${formatShort(draft.created_at, zone)}`
}

const TAB_BAR = 64 // the mobile tab bar under the composer, in px
const WIDE = '(min-width: 1280px)' // the canvas; narrower is the conversation

/**
 * One chat (DESIGN.md §4.1, FR-10, FR-40, FR-46). From 1280px a canvas: the check-in, the
 * history and the message box on one side, the drafts in a panel beside it (the newest version
 * of each, one tab per platform, a switcher inside it when a platform has two drafts). Narrower, a conversation like ChatGPT's (6 Dec 2026): every new
 * version appears under the message that asked for it, older ones fold to one line.
 */
export function ThreadPage() {
  const { id } = useParams()
  const thread = useThread(id)
  return thread.isPending ? (
    <ThreadSkeleton />
  ) : thread.isError ? (
    <div className="mx-auto max-w-column px-4 py-16 md:px-6">
      {/* Every state has the page's one heading, not only the loaded chat (audit P3-2). */}
      <h1 className="sr-only">Chat</h1>
      <ErrorNote>
        {thread.error.message}{' '}
        <Link to="/" className="text-thread underline underline-offset-4">
          Start a new chat
        </Link>
      </ErrorNote>
    </div>
  ) : (
    <ThreadView key={thread.data.id} thread={thread.data} />
  )
}

const layout =
  'mx-auto grid min-h-[calc(100vh-4rem)] max-w-[1240px] grid-cols-1 content-start gap-x-10 px-4 md:min-h-screen md:px-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] xl:grid-rows-[auto_1fr_auto]'

/** The loaded layout's frame, so nothing jumps when the chat arrives. */
function ThreadSkeleton() {
  return (
    <div aria-busy="true" className={layout}>
      <h1 className="sr-only">Loading the chat…</h1>
      <div className="flex justify-end pt-10 xl:col-start-1">
        <span className="h-12 w-2/3 rounded-bubble bg-sunken" />
      </div>
      <div className="pt-6 xl:col-start-2 xl:row-span-3 xl:row-start-1 xl:pt-10">
        <div className="rounded-panel border border-line p-5">
          <span className="block h-4 w-24 rounded-full bg-sunken" />
          <div className="mt-5 flex flex-col gap-3">
            {['w-11/12', 'w-full', 'w-3/4', 'w-1/2'].map((w) => (
              <span key={w} className={cn('h-3 rounded-full bg-sunken', w)} />
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}

/** What the drafts are doing right now (DESIGN.md §7). */
function useWriter(thread: Thread) {
  const generate = useGenerateInThread()
  const client = useQueryClient()
  const [pending, setPending] = useState<Platform[]>([])
  const [failures, setFailures] = useState<GenerateFailure[]>([])
  const [notices, setNotices] = useState<GenerateNotice[]>([])
  const [stopped, setStopped] = useState(false)
  const [question, setQuestion] = useState<{ text: string; platforms: Platform[] } | null>(null)
  const abort = useRef<AbortController | null>(null)

  function write(platforms: Platform[], reply: { answer?: string; anyway?: boolean } = {}) {
    if (!platforms.length || generate.isPending) return
    setStopped(false)
    setPending(platforms)
    abort.current = new AbortController()
    generate.mutate(
      {
        threadId: thread.id,
        platforms,
        ...reply,
        signal: abort.current.signal,
        // Each card replaces its "Writing…" as soon as it's ready, not when all are done.
        onCard: (platform, t) => {
          client.setQueryData(['threads', 'one', t.id], t)
          setPending((still) => still.filter((p) => p !== platform))
        },
      },
      {
        onSuccess: (t) => {
          // FR-59: too thin to write from, so one question came back instead of drafts.
          setQuestion(t.question ? { text: t.question.text, platforms } : null)
          // Only what failed is offered again, so a retry never duplicates a draft.
          setFailures(t.failures ?? [])
          setNotices(t.notices ?? [])
          // Files picked in the new-chat box go on the new drafts (FR-58).
          const before = new Set(thread.drafts.map((d) => d.id))
          const fresh = t.drafts.filter((d) => !before.has(d.id))
          void attachWaiting(thread.id, fresh, !t.failures?.length).then((changed) => {
            if (changed) void client.invalidateQueries({ queryKey: ['threads'] })
          })
        },
        onError: () => {
          if (abort.current?.signal.aborted) setStopped(true)
        },
        onSettled: () => setPending([]),
      },
    )
  }

  return {
    write,
    stop: () => abort.current?.abort(),
    pending,
    failures,
    notices,
    question,
    stopped,
    error: stopped ? null : generate.error,
    dismissNotices: () => setNotices([]),
  }
}

type Writer = ReturnType<typeof useWriter>
type Versions = Map<string, Array<{ message: ThreadMessage; card: ThreadCard }>>

function ThreadView({ thread }: { thread: Thread }) {
  const location = useLocation()
  const navigate = useNavigate()
  const live = thread.drafts.filter((d) => d.status !== 'discarded')
  const [active, setActive] = useState<string | null>(live[0]?.id ?? null)
  const [selection, setSelection] = useState('')
  const [announce, setAnnounce] = useState('')
  const writer = useWriter(thread)
  const revise = useReviseFor()
  const wide = useMedia(WIDE)
  const zone = useZone()
  const composer = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLElement>(null)
  const current = live.find((d) => d.id === active) ?? live[0] ?? null

  // Arriving with intent (the new-chat box, a notification, /drafts/:id): apply it once, then
  // clear it from history so a reload or Back doesn't do it again.
  useEffect(() => {
    const state = location.state as { draft?: string; write?: Platform[] } | null
    if (!state) return
    if (state.write?.length) writer.write(state.write)
    if (state.draft) {
      setActive(state.draft)
      if (matchMedia(WIDE).matches) panel.current?.scrollIntoView?.({ block: 'start' })
      else follow.current = true
    }
    navigate(location.pathname, { replace: true, state: null })
  }, [location.key]) // eslint-disable-line react-hooks/exhaustive-deps

  // New drafts: open the first new one and tell screen readers (§7).
  const ids = live.map((d) => d.id).join()
  const seenIds = useRef(new Set(live.map((d) => d.id)))
  useEffect(() => {
    const added = live.filter((d) => !seenIds.current.has(d.id))
    for (const d of added) seenIds.current.add(d.id)
    if (added.length) {
      setActive(added[0].id)
      setAnnounce(added.length === 1 ? 'Draft ready.' : `${added.length} drafts ready.`)
    }
  }, [ids]) // eslint-disable-line react-hooks/exhaustive-deps

  // Bars never hide focus (WCAG 2.4.11): the page scrolls with room for the composer.
  useLayoutEffect(() => {
    const el = composer.current
    if (!el) return
    const root = document.documentElement
    const update = () => {
      const below = matchMedia('(min-width: 768px)').matches ? 0 : TAB_BAR
      root.style.scrollPaddingBottom = `${el.offsetHeight + below + 16}px`
    }
    update()
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    watch?.observe(el)
    return () => {
      watch?.disconnect()
      root.style.scrollPaddingBottom = ''
    }
  }, [])

  const onSelectText = useCallback((t: string) => setSelection(t), [])
  // An edited check-in writes again for the platforms this chat already has (8 Dec 2026).
  const rewritePlatforms = [...new Set(live.map((d) => d.platform))]
  const byId = new Map(thread.drafts.map((d) => [d.id, d]))
  const checkinMessage = thread.messages.find((m) => m.role === 'user' && !m.draft_id)
  // Every card per draft, oldest first: the last one is in the panel, the rest are history.
  const versions: Versions = new Map()
  for (const m of thread.messages)
    if (m.card && m.draft_id)
      versions.set(m.draft_id, [...(versions.get(m.draft_id) ?? []), { message: m, card: m.card }])
  const newestIds = new Set([...versions.values()].map((v) => v[v.length - 1].message.id))
  const history = thread.messages.filter(
    (m) => m !== checkinMessage && (m.card || m.text) && (wide || !newestIds.has(m.id)),
  )
  const flow = thread.messages.filter((m) => m !== checkinMessage && (m.card || m.text))

  // The conversation follows new versions (6 Dec 2026): after your own change it scrolls to the
  // new version; if you scrolled up to read, a "New version" pill waits instead.
  const follow = useRef(false)
  const cards = useRef(new Map<string, HTMLElement>())
  const end = useRef<HTMLDivElement>(null)
  const atEnd = useRef(true)
  const [pill, setPill] = useState(false)
  const lastCard = [...thread.messages].reverse().find((m) => m.card)?.id
  const firstCard = useRef(true)
  const toCard = (id?: string) =>
    id && cards.current.get(id)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  useEffect(() => {
    const el = end.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const watch = new IntersectionObserver(([e]) => {
      atEnd.current = e.isIntersecting
      if (e.isIntersecting) setPill(false)
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [wide])
  useEffect(() => {
    if (wide || !lastCard) return
    // Opening the chat: start at the newest version, like any chat app.
    if (firstCard.current) {
      firstCard.current = false
      cards.current.get(lastCard)?.scrollIntoView?.({ block: 'start' })
      return
    }
    if (follow.current || atEnd.current) {
      follow.current = false
      toCard(lastCard)
    } else setPill(true)
  }, [lastCard, wide]) // eslint-disable-line react-hooks/exhaustive-deps
  const writingRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!wide && revise.busyFor) writingRef.current?.scrollIntoView?.({ block: 'end' })
  }, [revise.busyFor, wide])
  const onOwnChange = useCallback(() => {
    follow.current = true
  }, [])

  return (
    <div className={layout}>
      <h1 className="sr-only">{thread.title}</h1>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>

      <div className="pt-10 xl:col-start-1">
        {thread.checkin_id ? (
          <CheckinMessage
            checkinId={thread.checkin_id}
            text={thread.checkin_text}
            rewrites={rewritePlatforms.length > 0}
            onChanged={() => writer.write(rewritePlatforms)}
          />
        ) : (
          <p className="text-right text-sm text-muted">You deleted this check-in.</p>
        )}
      </div>

      {wide ? (
        <>
          <section
            ref={panel}
            aria-label="Drafts"
            className="scroll-mt-4 pt-6 xl:sticky xl:top-16 xl:col-start-2 xl:row-span-3 xl:row-start-1 xl:max-h-[calc(100vh-4rem)] xl:overflow-y-auto xl:overscroll-contain xl:pt-10 xl:pb-10"
          >
            <DraftPanel
              thread={thread}
              live={live}
              current={current}
              versions={versions}
              writer={writer}
              revise={revise}
              onActive={setActive}
              onSelectText={onSelectText}
            />
          </section>

          {history.length > 0 && (
            <section aria-label="History" className="pt-8 xl:col-start-1">
              <h2 className="mb-3 text-xs font-semibold text-muted">History</h2>
              <ol className="flex flex-col gap-3">
                {history.map((m) => {
                  const draft = m.draft_id ? byId.get(m.draft_id) : undefined
                  return (
                    <li key={m.id}>
                      {m.card && draft && newestIds.has(m.id) ? (
                        // The newest version is in the panel: one line here says it happened.
                        <VersionNote
                          message={m}
                          draft={draft}
                          from={draftTag(draft, thread.drafts, zone)}
                        />
                      ) : m.card && draft ? (
                        <FoldedCard
                          card={m.card}
                          draft={draft}
                          from={draftTag(draft, thread.drafts, zone)}
                        />
                      ) : (
                        <Plain message={m} />
                      )}
                    </li>
                  )
                })}
              </ol>
            </section>
          )}
        </>
      ) : (
        <>
          {flow.length > 0 && (
            <section ref={panel} aria-label="Conversation" className="scroll-mt-4 pt-6">
              <ol className="flex flex-col gap-4">
                {flow.map((m) => {
                  const draft = m.draft_id ? byId.get(m.draft_id) : undefined
                  const v = draft ? (versions.get(draft.id) ?? []) : []
                  const isLive =
                    m.card && draft && newestIds.has(m.id) && draft.status !== 'discarded'
                  return (
                    <li
                      key={m.id}
                      ref={(el) => {
                        if (el && m.card) cards.current.set(m.id, el)
                        else cards.current.delete(m.id)
                      }}
                      className="scroll-mt-20"
                    >
                      {m.card && draft && m.role === 'user' && (
                        <p className="mb-1 text-right text-xs text-muted">{noteText(m.text)}</p>
                      )}
                      {isLive && m.card && draft ? (
                        // Tapping a draft makes it the one the box replies to.
                        <div
                          onClickCapture={() => setActive(draft.id)}
                          onFocusCapture={() => setActive(draft.id)}
                        >
                          <DraftCard
                            key={m.id}
                            card={m.card}
                            draft={draft}
                            previous={v[v.length - 2]?.card}
                            busy={revise.busyFor === draft.id}
                            onRevise={(instruction) => {
                              setActive(draft.id)
                              revise.send(draft, instruction)
                            }}
                            onSelectText={onSelectText}
                            onChanged={onOwnChange}
                          />
                        </div>
                      ) : m.card && draft ? (
                        <FoldedCard card={m.card} draft={draft} onRestored={onOwnChange} />
                      ) : (
                        <Plain message={m} />
                      )}
                    </li>
                  )
                })}
              </ol>
            </section>
          )}

          {revise.busyFor && revise.instruction && (
            <div ref={writingRef} className="flex scroll-mt-20 flex-col gap-4 pt-4">
              <p className="ml-auto max-w-[85%] rounded-bubble bg-bubble px-5 py-2.5 text-md leading-writing whitespace-pre-wrap">
                <span className="sr-only">You: </span>
                {noteText(revise.instruction)}
              </p>
              <WritingCard
                platform={byId.get(revise.busyFor)?.platform ?? 'x'}
                revising
                onStop={revise.stop}
              />
            </div>
          )}
          {revise.errorFor && (
            <p role="alert" className="mt-4 flex flex-wrap items-center gap-2 text-sm text-danger">
              {revise.error}
              <Button size="sm" onClick={revise.retry} className="text-ink">
                Try again
              </Button>
            </p>
          )}
          {revise.stoppedFor && (
            <p className="mt-4 text-sm text-muted">
              Stopped. The draft is as it was; if the change finishes anyway, it shows up as a new
              version.
            </p>
          )}

          <section aria-label="Drafts" className="pt-4">
            <DraftPanel
              thread={thread}
              live={live}
              current={current}
              versions={versions}
              writer={writer}
              revise={revise}
              onActive={setActive}
              onSelectText={onSelectText}
              flow
            />
          </section>
          <div ref={end} aria-hidden className="h-px" />
        </>
      )}

      <div
        ref={composer}
        className="sticky bottom-0 z-[1] mt-auto bg-paper pt-6 pb-2 md:pb-4 xl:col-start-1 xl:row-start-3"
      >
        {pill && (
          <button
            type="button"
            onClick={() => {
              setPill(false)
              toCard(lastCard)
            }}
            className="absolute -top-8 left-1/2 inline-flex -translate-x-1/2 items-center gap-1 rounded-full border border-line bg-surface px-3 py-1.5 text-sm shadow-sm"
          >
            <Icon name="arrow-down" className="size-4" />
            New version
          </button>
        )}
        {current && (
          <ReplyBox
            draft={current}
            drafts={live}
            all={thread.drafts}
            selection={selection}
            revise={revise}
            picker={!wide}
            onClearSelection={() => setSelection('')}
            onTarget={setActive}
          />
        )}
      </div>
    </div>
  )
}

/**
 * The draft panel: an empty state with one action, the drafts as tabs, what is being written,
 * and anything that went wrong, each with a way on.
 */
function DraftPanel({
  thread,
  live,
  current,
  versions,
  writer,
  revise,
  onActive,
  onSelectText,
  flow = false,
}: {
  thread: Thread
  live: DraftRow[]
  current: DraftRow | null
  versions: Versions
  writer: Writer
  revise: Reviser
  onActive: (id: string) => void
  onSelectText: (text: string) => void
  /** In the conversation (phones): the drafts are in the chat, so only "+" and the states. */
  flow?: boolean
}) {
  const own = activeKey(useAIKeys().data)
  const fade = useScrollFade<HTMLDivElement>()
  const missing = PLATFORMS.filter((p) => !live.some((d) => d.platform === p))
  const platforms = PLATFORMS.filter((p) => live.some((d) => d.platform === p))
  // Back on a platform's tab, the draft you had open there; at first its newest one.
  const lastOpen = useRef<Partial<Record<Platform, string>>>({})
  useEffect(() => {
    if (current) lastOpen.current[current.platform] = current.id
  }, [current])
  const pickFor = (p: Platform) => {
    const ids = samePlatform(live, p).map((d) => d.id)
    const last = lastOpen.current[p]
    return last && ids.includes(last) ? last : ids[ids.length - 1]
  }
  const writing = writer.pending
  // Cards that were here when the chat opened don't replay the reveal.
  const seen = useRef(new Set([...versions.values()].map((v) => v[v.length - 1].message.id)))
  const failed = writer.failures.map((f) => f.platform)
  const nudge = writer.failures.some((f) => f.code === 'daily_limit')
    ? 'limit'
    : writer.failures.some((f) => f.code === 'ai_unavailable')
      ? 'busy'
      : null
  const empty = !live.length && !writing.length && !writer.failures.length

  useEffect(() => {
    const t = setTimeout(() => {
      for (const v of versions.values()) seen.current.add(v[v.length - 1].message.id)
    }, 1500)
    return () => clearTimeout(t)
  })

  return (
    <div className="flex flex-col gap-4">
      {writer.notices.length > 0 && (
        <div role="status" className="flex flex-col gap-1 rounded-panel bg-sunken p-3 text-sm">
          {writer.notices.map((n, i) => (
            <p key={i} className="text-signal">
              {LABEL[n.platform]}: {n.message}
              {/* The backend's OWN_KEY_FAILED notice: one tap to the key settings. */}
              {n.message.startsWith('Your key failed') && (
                <>
                  {' '}
                  <Link to="/profile?tab=ai" className="text-thread underline">
                    Fix key
                  </Link>
                </>
              )}
            </p>
          ))}
          <Button variant="ghost" onClick={writer.dismissNotices} className="self-start">
            Dismiss
          </Button>
        </div>
      )}

      {empty && !writer.stopped && !writer.error && writer.question && (
        <AskPanel question={writer.question} writer={writer} />
      )}
      {empty && !writer.stopped && !writer.error && !writer.question && (
        <EmptyPanel onWrite={writer.write} />
      )}

      {flow && missing.length > 0 && live.length > 0 && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild disabled={writing.length > 0}>
            <Chip className="self-start">
              <Icon name="plus" className="size-4" />
              Write for another platform
            </Chip>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {missing.map((p) => (
              <DropdownMenuItem key={p} onSelect={() => writer.write([p])}>
                <PlatformMark platform={p} />
                Write {p === 'x' ? 'an' : 'a'} {LABEL[p]} draft
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      )}

      {!flow && live.length > 0 && current && (
        // One tab per platform, in a fixed order (audit P2-3): a platform with two drafts
        // gets a switcher inside its panel instead of a second tab.
        <Tabs value={current.platform} onValueChange={(p) => onActive(pickFor(p as Platform))}>
          <div className="flex items-center gap-2">
            {platforms.length > 1 ? (
              <TabsList
                variant="line"
                aria-label="Drafts"
                ref={fade}
                className="scroll-row min-w-0 flex-1 justify-start"
              >
                {platforms.map((p) => {
                  const n = samePlatform(live, p).length
                  return (
                    <TabsTrigger key={p} value={p} className="flex-none px-3">
                      <PlatformMark platform={p} className="size-5" />
                      <span className="sr-only">
                        {LABEL[p]}
                        {n > 1 && `, ${n} drafts`}
                      </span>
                      {n > 1 && (
                        <span
                          aria-hidden
                          className="grid min-w-5 place-items-center rounded-full bg-sunken px-1 text-xs text-muted tabular-nums"
                        >
                          {n}
                        </span>
                      )}
                    </TabsTrigger>
                  )
                })}
              </TabsList>
            ) : (
              <span className="flex-1" />
            )}
            {missing.length > 0 && (
              <DropdownMenu>
                <Tooltip content="Write for another platform">
                  <DropdownMenuTrigger
                    aria-label="Write for another platform"
                    disabled={writing.length > 0}
                    className={iconButton}
                  >
                    <Icon name="plus" />
                  </DropdownMenuTrigger>
                </Tooltip>
                <DropdownMenuContent align="end">
                  {missing.map((p) => (
                    <DropdownMenuItem key={p} onSelect={() => writer.write([p])}>
                      <PlatformMark platform={p} />
                      Write {p === 'x' ? 'an' : 'a'} {LABEL[p]} draft
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
          {platforms.map((p) => {
            // Radix renders only the open panel, so only the current draft's is filled.
            const d = p === current.platform ? current : null
            const v = d ? (versions.get(d.id) ?? []) : []
            const newest = v[v.length - 1]
            return (
              <TabsContent key={p} value={p} className="mt-3">
                {d && (
                  <DraftSwitcher draft={d} drafts={live} all={thread.drafts} onPick={onActive} />
                )}
                {d && newest && (
                  <>
                    {revise.busyFor === d.id ? (
                      <WritingCard platform={d.platform} revising onStop={revise.stop} />
                    ) : (
                      <DraftCard
                        key={newest.message.id}
                        card={newest.card}
                        draft={d}
                        previous={v[v.length - 2]?.card}
                        fresh={!seen.current.has(newest.message.id)}
                        busy={revise.busyFor !== null}
                        onRevise={(instruction) => revise.send(d, instruction)}
                        onSelectText={onSelectText}
                      />
                    )}
                    {revise.errorFor === d.id && (
                      <p
                        role="alert"
                        className="mt-2 flex flex-wrap items-center gap-2 text-sm text-danger"
                      >
                        {revise.error}
                        <Button size="sm" onClick={revise.retry} className="text-ink">
                          Try again
                        </Button>
                      </p>
                    )}
                    {revise.stoppedFor === d.id && (
                      <p className="mt-2 text-sm text-muted">
                        Stopped. The draft is as it was; if the change finishes anyway, it shows up
                        as a new version.
                      </p>
                    )}
                  </>
                )}
              </TabsContent>
            )
          })}
        </Tabs>
      )}

      {writing.map((p) => (
        <WritingCard key={p} platform={p} onStop={writer.stop} notify />
      ))}

      {writer.stopped && (
        <div className="rounded-panel border border-line p-4 text-sm">
          <p>Stopped. Your check-in is saved; if the drafts finish anyway, they show up here.</p>
          <Button onClick={() => writer.write(savedPlatforms())} className="mt-3">
            Write drafts again
          </Button>
        </div>
      )}

      {writer.error && (
        <div role="alert" className="rounded-panel border border-line p-4 text-sm">
          <p className="text-danger">{writer.error.message} Your check-in is saved.</p>
          <Button onClick={() => writer.write(savedPlatforms())} className="mt-3">
            Try again
          </Button>
        </div>
      )}

      {writer.failures.length > 0 && !writing.length && (
        // One card level: the free-key offer is the only box here.
        <div className="flex flex-col gap-3">
          {sameReason(writer.failures).map(({ platforms, code, message }) => (
            <p
              key={platforms.join()}
              role={code === 'daily_limit' ? 'status' : 'alert'}
              className="flex items-start gap-2 text-sm"
            >
              <span className="flex flex-none gap-1">
                {platforms.map((p) => (
                  <PlatformMark key={p} platform={p} />
                ))}
              </span>
              {/* The daily limit is not an error, so it isn't red. */}
              <span className={code === 'daily_limit' ? 'text-muted' : 'text-danger'}>
                {joinNames(platforms.map((p) => LABEL[p]))}: {message}
              </span>
            </p>
          ))}
          {nudge && (
            // Saving a key writes the drafts that failed straight away: no extra tap.
            <AddKeyNudge reason={nudge} onSaved={() => writer.write(failed)} />
          )}
          {/* At the limit, trying again only fails again: the offer above is the way on. */}
          {nudge !== 'limit' && (
            <Button onClick={() => writer.write(failed)} className="self-start">
              {failed.length === 1 ? `Try ${LABEL[failed[0]]} again` : 'Try again'}
            </Button>
          )}
          {nudge === 'busy' && <ManualFallback checkin={thread.checkin_text} />}
        </div>
      )}

      {/* First run: two optional questions after the first draft, never before it. */}
      {live.length > 0 && !writing.length && <VoiceSetup />}

      {own?.provider && live.length > 0 && (
        <p className="inline-flex items-center gap-1 self-start rounded-full bg-sunken px-3 py-1 text-xs text-muted">
          <Icon name="check" className="size-3" />
          Using your {own.provider.name.replace(/ \(.*\)$/, '')} key
        </p>
      )}
    </div>
  )
}

/**
 * Two or more drafts for one platform (audit P2-3): a row of chips, one per draft, oldest
 * first, each named by its number and the time it was written. The pressed one is the draft
 * below, the one Approve and the message box act on. Nothing shows for a single draft.
 */
function DraftSwitcher({
  draft,
  drafts,
  all,
  onPick,
}: {
  draft: DraftRow
  /** The live drafts: the chips. */
  drafts: DraftRow[]
  /** Every draft of the chat, for the numbers History uses too. */
  all: DraftRow[]
  onPick: (id: string) => void
}) {
  const zone = useZone()
  const same = samePlatform(drafts, draft.platform)
  if (same.length < 2) return null
  return (
    <div
      role="group"
      aria-label={`${LABEL[draft.platform]} drafts in this chat`}
      className="mb-3 flex flex-wrap items-center gap-2"
    >
      {same.map((d) => (
        <Chip key={d.id} on={d.id === draft.id} onClick={() => onPick(d.id)}>
          Draft {samePlatform(all, d.platform).indexOf(d) + 1}{' '}
          <span className="text-xs opacity-80 tabular-nums">
            · {formatShort(d.created_at, zone)}
          </span>
          {d.status !== 'draft' && <span className="text-xs"> · {STATUS_LABEL[d.status]}</span>}
        </Chip>
      ))}
      <span className="sr-only" aria-live="polite">
        Draft {same.findIndex((d) => d.id === draft.id) + 1} of {same.length} open
      </span>
    </div>
  )
}

/**
 * Ask instead of guessing (FR-59): "Today I shipped" says nothing about what, so the chat
 * asks one question. Answer it, use a recent GitHub day (dated, so old work is never called
 * today), or write from the profile anyway.
 */
function AskPanel({
  question,
  writer,
}: {
  question: { text: string; platforms: Platform[] }
  writer: Writer
}) {
  const [answer, setAnswer] = useState('')
  const days = useGitHubRecent().data ?? []
  const boxId = useId()
  const send = (reply: { answer?: string; anyway?: boolean }) =>
    writer.write(question.platforms, reply)
  return (
    <section aria-labelledby={`${boxId}-q`} className="flex flex-col gap-3">
      <p id={`${boxId}-q`} className="flex items-start gap-2 text-md">
        <Icon name="nib" className="mt-1 size-4 flex-none text-thread" />
        {question.text}
      </p>
      <Composer
        id={boxId}
        label="Your answer"
        value={answer}
        onChange={setAnswer}
        onSubmit={() => send({ answer: answer.trim() })}
        canSubmit={Boolean(answer.trim())}
        placeholder="Answer in a line or two…"
        sendLabel="Write drafts"
        rows={2}
      />
      <div className="flex flex-wrap items-center gap-2">
        {days.map((d) => {
          const label = formatDay(d.day)
          return (
            <Chip key={d.day} onClick={() => send({ answer: githubDayText(d, label) })}>
              <Icon name="clock" className="size-4" />
              Use GitHub · {label}
            </Chip>
          )
        })}
        <Button variant="ghost" onClick={() => send({ anyway: true })}>
          Write from my profile anyway
        </Button>
      </div>
    </section>
  )
}

function EmptyPanel({ onWrite }: { onWrite: (p: Platform[]) => void }) {
  const [platforms, setPlatforms] = useState<Platform[]>(savedPlatforms)
  return (
    <div className="rounded-panel border border-dashed border-edge p-6">
      <p className="flex items-center gap-2 font-semibold">
        <Icon name="nib" className="size-4 text-thread" />
        Your drafts appear here
      </p>
      <p className="mt-1 text-sm text-muted">
        Pick where you post. Each draft can be changed with one click after.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <PlatformChips value={platforms} onChange={setPlatforms} />
        <Button
          variant="primary"
          disabled={!platforms.length}
          onClick={() => {
            savePlatforms(platforms)
            onWrite(platforms)
          }}
          className="ml-auto"
        >
          Write drafts
        </Button>
      </div>
    </div>
  )
}

/**
 * A change being written for one draft, with Stop. The card's chips and the message box
 * share it, so the card shows "Rewriting…" whichever started it.
 */
function useReviseFor() {
  const [busyFor, setBusyFor] = useState<string | null>(null)
  const [errorFor, setErrorFor] = useState<string | null>(null)
  const [stoppedFor, setStoppedFor] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [last, setLast] = useState<{ draft: DraftRow; instruction: string; selection?: string }>()
  const revise = useReviseAnyDraft()
  const abort = useRef<AbortController | null>(null)

  function send(
    draft: DraftRow,
    instruction: string,
    selection?: string,
    done?: () => void,
    failed?: () => void,
    /** An approved post came back with a change: it needs moving back to drafts (rule 4). */
    held?: () => void,
  ) {
    if (busyFor || !instruction.trim()) return
    setLast({ draft, instruction, selection })
    setBusyFor(draft.id)
    setErrorFor(null)
    setStoppedFor(null)
    abort.current = new AbortController()
    revise.mutate(
      {
        id: draft.id,
        instruction: instruction.trim(),
        ...(selection && { selection }),
        signal: abort.current.signal,
      },
      {
        onSuccess: () => done?.(),
        onError: (e) => {
          failed?.()
          if (
            held &&
            draft.status === 'approved' &&
            e instanceof ApiError &&
            e.code === 'not_editable'
          )
            held()
          else if (abort.current?.signal.aborted) setStoppedFor(draft.id)
          else {
            setError(`${e.message} Your text is still here.`)
            setErrorFor(draft.id)
          }
        },
        onSettled: () => setBusyFor(null),
      },
    )
  }
  return {
    send,
    busyFor,
    errorFor,
    stoppedFor,
    error,
    /** What was asked, shown as your message while it is written. */
    instruction: last?.instruction,
    stop: () => abort.current?.abort(),
    retry: () => last && send(last.draft, last.instruction, last.selection),
  }
}

type Reviser = ReturnType<typeof useReviseFor>

/**
 * The day's check-in (FR-6): edit it, or delete it. Drafts already made from it stay; saving
 * changed text writes new drafts from it for the chat's platforms (`onChanged`).
 */
function CheckinMessage({
  checkinId,
  text,
  rewrites,
  onChanged,
}: {
  checkinId: string
  text: string
  /** Saving writes new drafts, so the button says so. */
  rewrites: boolean
  onChanged: () => void
}) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(text)
  const patch = usePatchCheckin()
  const remove = useDeleteCheckin()
  const boxId = useId()
  const error = patch.error
  return (
    <div className="group ml-auto max-w-[85%]">
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!value.trim()) return
            if (value.trim() === text.trim()) return setEditing(false)
            patch.mutate(
              { id: checkinId, text: value },
              {
                onSuccess: () => {
                  setEditing(false)
                  onChanged()
                },
              },
            )
          }}
        >
          <label htmlFor={boxId} className="mb-1 block text-right text-sm font-semibold">
            Check-in text
          </label>
          <textarea
            id={boxId}
            value={value}
            maxLength={4000}
            onChange={(e) => setValue(e.target.value)}
            className="block w-full rounded-panel border border-edge bg-surface px-4 py-3 text-md leading-writing [field-sizing:content]"
          />
          <div className="mt-2 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={patch.isPending || !value.trim()}>
              {rewrites ? 'Save and write new drafts' : 'Save check-in'}
            </Button>
          </div>
        </form>
      ) : (
        <>
          <p className="rounded-bubble bg-bubble px-5 py-2.5 text-md leading-writing whitespace-pre-wrap">
            <span className="sr-only">Your check-in: </span>
            {text}
          </p>
          {/* Quiet until hovered or focused, like a chat app's message actions. */}
          <p className="mt-1 flex justify-end gap-1 text-sm transition-opacity duration-(--duration) md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
            <Button
              variant="ghost"
              onClick={() => {
                setValue(text)
                setEditing(true)
              }}
              className="min-h-8"
            >
              Edit check-in
            </Button>
            <ConfirmDialog
              trigger="Delete check-in"
              triggerClassName={cn(ghost, 'min-h-8 hover:text-danger')}
              title="Delete this check-in?"
              description="The drafts made from it stay in this chat. This can't be undone."
              confirm="Delete check-in"
              busy={remove.isPending}
              error={remove.error?.message}
              onConfirm={() => remove.mutate(checkinId)}
            />
          </p>
        </>
      )}
      {error && <ErrorNote className="mt-1 text-right">{error.message}</ErrorNote>}
    </div>
  )
}

/** On wide screens the newest version is in the panel; the chat keeps one line for it. */
function VersionNote({
  message,
  draft,
  from = '',
}: {
  message: ThreadMessage
  draft: DraftRow
  /** " 2 · Tue 14:05" when the chat has two drafts for this platform. */
  from?: string
}) {
  if (!message.card) return null
  const firstLine = message.card.text.split('\n').find((l) => l.trim()) ?? ''
  return (
    <p className="flex min-w-0 items-center gap-2 text-sm text-muted">
      <PlatformMark platform={draft.platform} />
      <span className="flex-none">
        {LABEL[draft.platform]} draft{from} · v{message.card.number}
        {message.role === 'user' && ` · ${noteText(message.text)}`}
      </span>
      {/* Two drafts for one platform: their first words tell them apart. */}
      {from && <span className="min-w-0 truncate">{firstLine}</span>}
    </p>
  )
}

function Plain({ message }: { message: ThreadMessage }) {
  if (!message.text) return null
  return message.role === 'user' ? (
    <p className="ml-auto max-w-[85%] rounded-bubble bg-bubble px-5 py-2.5 text-md leading-writing whitespace-pre-wrap">
      <span className="sr-only">You: </span>
      {noteText(message.text)}
    </p>
  ) : (
    <p className="text-sm text-muted">{message.text}</p>
  )
}

/**
 * "Tell it what to change" (§4.1): goes to the draft open in the panel. A sentence selected
 * in the draft scopes the change to it. "/" lists the quick changes and switches drafts.
 */
function ReplyBox({
  draft,
  drafts,
  all,
  selection,
  revise,
  picker = false,
  onClearSelection,
  onTarget,
}: {
  draft: DraftRow
  drafts: DraftRow[]
  /** Every draft of the chat, so two X drafts are named as History names them. */
  all: DraftRow[]
  selection: string
  revise: Reviser
  /** Phones: say which draft the box changes, and switch it, above the box. */
  picker?: boolean
  onClearSelection: () => void
  onTarget: (id: string) => void
}) {
  const [text, setText] = useState('')
  // An AI change to an approved post would make text you haven't approved (rule 4): ask first.
  const [held, setHeld] = useState<string | null>(null)
  const patch = usePatchAnyDraft()
  const zone = useZone()
  const boxId = useId()
  const name = LABEL[draft.platform]
  const posted = draft.status === 'published'
  const busy = revise.busyFor !== null
  const carried = draft.attachments ?? []
  const files = usePickedFiles(carried)
  const attach = useDraftAttachments()
  const canAttach = draft.status === 'draft' || draft.status === 'approved'

  // Picked files go straight onto the draft open above: there's nothing to send (FR-58).
  async function addFiles(list: File[]) {
    const kept = await files.add(list)
    files.clear()
    const take = draft.platform === 'x' ? kept.filter((f) => f.meta.kind !== 'pdf') : kept
    if (take.length < kept.length) {
      files.setNote('X can’t post PDFs.')
      kept.filter((f) => !take.includes(f)).forEach((f) => void drop(f.meta.id))
    }
    if (!take.length) return
    attach.mutate(
      { draft, add: take.map((f) => f.meta) },
      { onError: (e) => files.setNote(e.message) },
    )
  }

  function send(instruction: string, target: DraftRow = draft) {
    if (!instruction.trim()) return
    setHeld(null)
    // Your message moves into the chat while it's written; it comes back here if it fails.
    // Questions work on any post; a change to an approved one asks first (rule 4).
    const typed = text
    setText('')
    revise.send(
      target,
      instruction,
      selection || undefined,
      onClearSelection,
      () => setText(typed),
      () => setHeld(instruction),
    )
  }

  async function unapproveAndSend(instruction: string) {
    await patch.mutateAsync({ id: draft.id, status: 'draft' })
    send(instruction, { ...draft, status: 'draft' })
  }

  const commands: Command[] = [
    ...[...QUICK, ...MORE_QUICK].map((q) => ({
      name: q
        .toLowerCase()
        .replace(/^more /, '')
        .replace(/^add a /, ''),
      hint: q,
      run: () => send(q),
    })),
    { name: 'again', hint: 'Another version', run: () => send(AGAIN) },
    // One command per other platform, to its newest draft (two X drafts aren't two "/x").
    ...PLATFORMS.filter((p) => p !== draft.platform && drafts.some((d) => d.platform === p)).map(
      (p) => ({
        name: p,
        hint: `Change the ${LABEL[p]} draft instead`,
        run: () => {
          const newest = samePlatform(drafts, p).pop()
          if (newest) onTarget(newest.id)
        },
      }),
    ),
  ]

  const others = drafts.length > 1
  return (
    <div>
      {held && (
        <div role="alert" className="mb-2 rounded-panel border border-line bg-surface p-3 text-sm">
          <p>
            It’s approved
            {draft.scheduled_for ? ` for ${formatShort(draft.scheduled_for, zone)}` : ''}. Changing
            it moves it back to drafts, so you’ll approve it again.
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={patch.isPending}
              onClick={() => void unapproveAndSend(held)}
            >
              Move to drafts and change it
            </Button>
            <Button variant="ghost" onClick={() => setHeld(null)}>
              Keep it approved
            </Button>
          </div>
          {patch.error && <ErrorNote className="mt-1">{patch.error.message}</ErrorNote>}
        </div>
      )}
      {picker && others && (
        <div className="mb-2 flex items-center gap-1 text-sm text-muted">
          Replying to
          <DropdownMenu>
            <DropdownMenuTrigger
              aria-label={`Replying to the ${name} draft${draftTag(draft, all, zone)}. Change`}
              className="inline-flex min-h-8 items-center gap-1 rounded-full px-2 hover:bg-sunken"
            >
              <PlatformMark platform={draft.platform} />
              <Icon name="chevron-down" className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              {drafts.map((d) => (
                <DropdownMenuItem key={d.id} onSelect={() => onTarget(d.id)}>
                  <PlatformMark platform={d.platform} />
                  The {LABEL[d.platform]} draft{draftTag(d, all, zone)}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      {selection && (
        <p className="mb-2 flex max-w-full items-center gap-2 text-sm">
          <span className="flex min-w-0 items-center gap-2 rounded-full bg-sunken py-1 pr-1 pl-3">
            <span className="truncate">Only this part: “{selection}”</span>
            <button
              type="button"
              onClick={onClearSelection}
              aria-label="Change the whole draft instead"
              className="grid size-7 flex-none place-items-center rounded-full hover:bg-line"
              data-compact
            >
              <Icon name="x" className="size-4" />
            </button>
          </span>
        </p>
      )}
      <Composer
        id={boxId}
        label={`Tell it what to change in the ${name} draft`}
        value={text}
        onChange={setText}
        onSubmit={() => send(text)}
        canSubmit={Boolean(text.trim())}
        busy={busy}
        onStop={revise.stop}
        placeholder={posted ? `Ask about the posted ${name} draft…` : 'Ask for a change…'}
        sendLabel="Send"
        commands={commands}
        voice
        attach={
          canAttach
            ? {
                onFiles: (f) => void addFiles(f),
                items: [],
                onRemove: () => {},
                note: files.note,
                label: `Add files to the ${name} draft`,
              }
            : undefined
        }
      />
    </div>
  )
}
