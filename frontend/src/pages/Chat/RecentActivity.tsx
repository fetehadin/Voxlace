import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { StatusPill } from '../../components/StatusPill'
import { useDrafts } from '../../api/drafts'
import { useZone } from '../../api/me'
import { useThreads } from '../../api/threads'
import type { DraftRow } from '../../api/types'
import { Icon } from '../../components/Icon'
import { PlatformMark } from '../../components/PlatformMark'
import { LABEL } from '../../lib/platforms'
import { remember, remembered } from '../../lib/storage'
import { formatEdited } from '../../lib/time'

const SHOWN = 5

/** Newest edit first; discarded drafts aren't work to pick up. */
export function recentDrafts(items: DraftRow[], count = SHOWN): DraftRow[] {
  return [...items]
    .filter((d) => d.status !== 'discarded')
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, count)
}

/**
 * Under the new-chat box (DESIGN.md §4.1, 30 Nov 2026): the drafts you touched last, with
 * their status and when, so you can pick one up. Secondary to the box: quiet type, no cards.
 * Phones have no sidebar, so their recent chats are listed here too.
 */
export function RecentActivity() {
  const drafts = useDrafts({})
  const threads = useThreads().data?.items.filter((t) => !t.archived) ?? []
  const zone = useZone()
  const recent = recentDrafts(drafts.data?.items ?? [])
  if (!recent.length && !threads.length) return null

  return (
    <div className="mt-14 flex flex-col gap-10">
      {recent.length > 0 && (
        <Fold
          id="recent-drafts"
          title="Recent drafts"
          to="/drafts/x"
          more="All drafts"
          summary={<DraftsSummary drafts={recent} />}
        >
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {recent.map((d) => (
              <li key={d.id}>
                <Link
                  to={`/drafts/${d.id}`}
                  className="-mx-2 flex min-h-12 items-start gap-3 rounded-control px-2 py-2.5 transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken sm:items-center"
                >
                  <PlatformMark platform={d.platform} className="mt-0.5 size-4 sm:mt-0" />
                  <span className="sr-only">{LABEL[d.platform]}:</span>
                  {/* Phones: the text gets its own line, status and time under it. */}
                  <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                    <span className="min-w-0 flex-1 truncate text-sm">{firstLine(d.text)}</span>
                    <span className="flex flex-none items-center gap-2 sm:gap-3">
                      <Status draft={d} />
                      <span className="text-xs text-muted tabular-nums sm:w-16 sm:text-right">
                        {formatEdited(d.updated_at, zone)}
                      </span>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Fold>
      )}

      {threads.length > 0 && (
        <Fold
          id="recent-chats"
          title="Recent chats"
          to="/chats"
          more="All chats"
          className="md:hidden"
          summary={<span>{chatCount(Math.min(threads.length, SHOWN))}</span>}
        >
          <ul className="mt-2 divide-y divide-line border-y border-line">
            {threads.slice(0, SHOWN).map((t) => (
              <li key={t.id}>
                <Link
                  to={`/chat/${t.id}`}
                  className="flex min-h-12 items-center gap-3 py-2.5 text-sm"
                >
                  <span className="min-w-0 flex-1 truncate">{t.title}</span>
                  <span className="flex-none text-xs text-muted tabular-nums">
                    {formatEdited(t.updated_at, zone)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Fold>
      )}

      <Link
        to="/checkins"
        className="inline-flex items-center gap-1.5 self-start text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
        data-button
      >
        <Icon name="clock" className="size-4" />
        Past check-ins
      </Link>
    </div>
  )
}

/**
 * A list under the box that folds away (product owner, 3 Dec 2026): closed, it's one quiet
 * row with what's inside ("𝕏 in ✈ · 4 drafts · 1 posted"); open, the list. Closed by default so
 * the page stays calm; the browser remembers the choice per list.
 */
function Fold({
  id,
  title,
  to,
  more,
  summary,
  className,
  children,
}: {
  id: string
  title: string
  to: string
  more: string
  summary: ReactNode
  className?: string
  children: ReactNode
}) {
  const key = `voxlace.home.${id}`
  const [open, setOpen] = useState(() => remembered(key, false))
  return (
    <section aria-labelledby={id} className={className}>
      <div className="flex items-center justify-between gap-3">
        {/* A heading holding the button, the accordion pattern (a heading can't sit in one). */}
        <h2 id={id} className="min-w-0 flex-1 text-xs">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            onClick={() => {
              remember(key, !open)
              setOpen(!open)
            }}
            className="-ml-2 flex min-h-9 w-full items-center gap-2 rounded-control px-2 text-left text-muted transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken hover:text-ink"
          >
            <Icon name={open ? 'chevron-down' : 'chevron-right'} className="size-3.5 flex-none" />
            <span className="flex-none font-semibold whitespace-nowrap">{title}</span>
            {!open && (
              <span className="flex min-w-0 items-center gap-2 overflow-hidden">{summary}</span>
            )}
          </button>
        </h2>
        <Link
          to={to}
          className="flex-none text-xs text-muted underline-offset-4 hover:text-ink hover:underline"
          data-button
        >
          {more}
        </Link>
      </div>
      {open && <div id={`${id}-list`}>{children}</div>}
    </section>
  )
}

/** Closed: the latest drafts' logos and how many are in each state. */
function DraftsSummary({ drafts }: { drafts: DraftRow[] }) {
  const counts = [
    ['draft', 'draft', 'drafts'],
    ['approved', 'approved', 'approved'],
    ['published', 'posted', 'posted'],
  ]
    .map(([status, one, many]) => {
      const n = drafts.filter((d) => d.status === status).length
      return n ? `${n} ${n === 1 ? one : many}` : ''
    })
    .filter(Boolean)
  return (
    <>
      <span aria-hidden="true" className="flex flex-none items-center gap-1">
        {drafts.map((d) => (
          <PlatformMark key={d.id} platform={d.platform} className="size-3.5" />
        ))}
      </span>
      <span className="truncate font-normal">{counts.join(' · ')}</span>
    </>
  )
}

function Status({ draft }: { draft: DraftRow }) {
  return <StatusPill status={draft.status} />
}

const firstLine = (text: string) => text.split('\n').find((l) => l.trim()) ?? ''

const chatCount = (n: number) => `${n} ${n === 1 ? 'chat' : 'chats'}`
