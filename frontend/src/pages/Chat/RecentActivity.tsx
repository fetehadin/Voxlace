import { Link } from 'react-router'
import { useDrafts } from '../../api/drafts'
import { useZone } from '../../api/me'
import { useThreads } from '../../api/threads'
import type { DraftRow } from '../../api/types'
import { Icon } from '../../components/Icon'
import { PlatformMark } from '../../components/PlatformMark'
import { LABEL, STATUS_LABEL } from '../../lib/platforms'
import { formatEdited } from '../../lib/time'
import { cn } from '../../lib/utils'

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
        <section aria-labelledby="recent-drafts">
          <Heading id="recent-drafts" to="/drafts/x" more="All drafts">
            Recent drafts
          </Heading>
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
        </section>
      )}

      {threads.length > 0 && (
        <section aria-labelledby="recent-chats" className="md:hidden">
          <Heading id="recent-chats" to="/chats" more="All chats">
            Recent chats
          </Heading>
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
        </section>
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

function Heading({
  id,
  to,
  more,
  children,
}: {
  id: string
  to: string
  more: string
  children: string
}) {
  return (
    <div className="flex items-baseline justify-between">
      <h2 id={id} className="text-xs font-semibold text-muted">
        {children}
      </h2>
      <Link
        to={to}
        className="text-xs text-muted underline-offset-4 hover:text-ink hover:underline"
        data-button
      >
        {more}
      </Link>
    </div>
  )
}

/** Status in words with a mark, never colour alone (DESIGN.md §6 StatusBadge). */
function Status({ draft }: { draft: DraftRow }) {
  const approved = draft.status === 'approved'
  return (
    <span
      className={cn(
        'inline-flex flex-none items-center gap-1 rounded-full px-2 py-0.5 text-xs',
        approved || draft.status === 'published' ? 'bg-sunken text-ink' : 'text-muted',
      )}
    >
      {approved && <Icon name="check" className="size-3" />}
      {STATUS_LABEL[draft.status]}
    </span>
  )
}

const firstLine = (text: string) => text.split('\n').find((l) => l.trim()) ?? ''
