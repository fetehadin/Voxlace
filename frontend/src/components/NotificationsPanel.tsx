import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useDrafts } from '../api/drafts'
import { useNotifications } from '../api/me'
import type { Notifications } from '../api/types'
import { groupNotices, UPCOMING_DAYS } from '../lib/notifications'
import { ghost, primary } from '../lib/ui'
import { cn } from '../lib/utils'
import { Icon } from './Icon'
import { NotificationCard } from './NotificationCard'
import { SheetClose } from './ui/sheet'

/** How many things need action: the bell's number (never Upcoming or Completed). */
export const needsAction = (n?: Notifications) =>
  n ? n.due.length + n.missed.length + (n.checkin_reminder ? 1 : 0) : 0

/** Upcoming shows this many, then "Show n more". */
const FOLD = 5

/** The current time, moved on every minute, so "12 min late" stays true while it's open. */
function useNow() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(t)
  }, [])
  return now
}

/**
 * The notification center (DESIGN.md §2, FR-35, FR-36, FR-42; 30 Nov 2026): today's
 * check-in reminder, then Needs attention (bot failures, missed and due posts), Upcoming
 * (the next week) and Completed (posted in the last day). Built from GET /me/notifications
 * and GET /drafts only; nothing is stored about having seen it. Nothing is posted without a
 * click (rule 4).
 */
export function NotificationsPanel() {
  const now = useNow()
  // The lists' window is fixed when the panel opens, so the queries don't restart each minute.
  const [range] = useState(() => {
    const from = new Date()
    const to = new Date(from.getTime() + UPCOMING_DAYS * 86_400_000)
    return { scheduled_from: from.toISOString(), scheduled_to: to.toISOString() }
  })
  const notifications = useNotifications()
  const ahead = useDrafts({ status: 'approved', ...range })
  const posted = useDrafts({ status: 'published' })
  const [said, setSaid] = useState('')
  const [showAll, setShowAll] = useState(false)

  const n = notifications.data
  const { attention, upcoming, completed } = groupNotices(
    n,
    ahead.data?.items ?? [],
    posted.data?.items ?? [],
    now,
  )
  const shownUpcoming = showAll ? upcoming : upcoming.slice(0, FOLD)
  const card = (
    draft: (typeof upcoming)[number],
    kind: Parameters<typeof NotificationCard>[0]['kind'],
  ) => <NotificationCard key={draft.id} draft={draft} kind={kind} now={now} onDone={setSaid} />

  const live = (
    <p aria-live="polite" className={cn('text-sm text-muted', !said && 'sr-only')}>
      {said}
    </p>
  )

  if (notifications.isPending)
    return (
      <div aria-busy="true" aria-label="Loading notifications" className="flex flex-col gap-3">
        {[0, 1].map((i) => (
          <div key={i} className="rounded-panel border border-line p-4">
            <span className="block h-3 w-1/3 rounded-full bg-sunken" />
            <span className="mt-3 block h-3 w-11/12 rounded-full bg-sunken" />
            <span className="mt-2 block h-3 w-1/2 rounded-full bg-sunken" />
          </div>
        ))}
      </div>
    )

  if (notifications.isError)
    return (
      <div role="alert" className="text-sm">
        <p className="text-danger">{notifications.error.message}</p>
        <button
          type="button"
          onClick={() => void notifications.refetch()}
          className={cn(ghost, 'mt-2 -ml-3')}
        >
          Try again
        </button>
      </div>
    )

  if (!n?.checkin_reminder && !attention.length && !upcoming.length && !completed.length)
    return (
      <div className="flex flex-col items-center px-4 py-12 text-center">
        <span className="grid size-10 place-items-center rounded-full bg-sunken text-muted">
          <Icon name="check" />
        </span>
        <p className="mt-4 font-semibold">You're all caught up</p>
        <p className="mt-1 max-w-64 text-sm text-balance text-muted">
          Posts that need you show up here. Nothing goes out without your click.
        </p>
        {live}
      </div>
    )

  return (
    <div className="flex flex-col gap-7">
      {live}
      {n?.checkin_reminder && (
        <Group id="notice-today" title="Today">
          <li className="flex items-center gap-3 rounded-panel border border-line p-4 text-sm">
            <Icon name="chat" className="size-4 flex-none text-muted" />
            <p className="min-w-0 flex-1">You haven't written today's check-in.</p>
            <SheetClose asChild>
              <Link to="/" className={cn(primary, 'min-h-9 px-3.5')} data-button>
                Write it
              </Link>
            </SheetClose>
          </li>
        </Group>
      )}
      {attention.length > 0 && (
        <Group id="notice-attention" title="Needs attention" count={attention.length}>
          {attention.map((a) => card(a.draft, a.kind))}
        </Group>
      )}
      {upcoming.length > 0 && (
        <Group id="notice-upcoming" title="Upcoming" count={upcoming.length}>
          {shownUpcoming.map((d) => card(d, 'upcoming'))}
          {upcoming.length > FOLD && (
            <li>
              <button
                type="button"
                aria-expanded={showAll}
                onClick={() => setShowAll(!showAll)}
                className={cn(ghost, '-ml-3')}
              >
                {showAll ? 'Show fewer' : `Show ${upcoming.length - FOLD} more`}
              </button>
            </li>
          )}
        </Group>
      )}
      {completed.length > 0 && (
        <Group
          id="notice-completed"
          title="Completed"
          count={completed.length}
          hint="Last 24 hours"
        >
          {completed.map((d) => card(d, 'completed'))}
        </Group>
      )}
    </div>
  )
}

function Group({
  id,
  title,
  count,
  hint,
  children,
}: {
  id: string
  title: string
  count?: number
  hint?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="flex items-baseline gap-2 text-xs font-semibold text-muted">
        {title}
        {count !== undefined && (
          <span className="rounded-full bg-sunken px-1.5 text-ink tabular-nums">{count}</span>
        )}
        {hint && <span className="ml-auto font-normal">{hint}</span>}
      </h3>
      <ul className="mt-2.5 flex flex-col gap-2.5">{children}</ul>
    </section>
  )
}
