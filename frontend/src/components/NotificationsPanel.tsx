import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { useDrafts } from '../api/drafts'
import { useNotifications, useZone } from '../api/me'
import type { DraftRow, Notifications } from '../api/types'
import { attentionKeys, groupNotices, type NoticeKind, UPCOMING_DAYS } from '../lib/notifications'
import { markRead, noticeKey, reminderKey, useReadNotices } from '../lib/seenNotices'
import { dateIn } from '../lib/time'
import { ghost, primary } from '../lib/ui'
import { cn } from '../lib/utils'
import { Icon, type IconName } from './Icon'
import { NotificationCard } from './NotificationCard'
import { SheetClose } from './ui/sheet'

/** Everything that needs action: whether the bell shows at all. */
export const needsAction = (n?: Notifications) =>
  n ? n.due.length + n.missed.length + (n.checkin_reminder ? 1 : 0) : 0

/** The bell's number: what needs action and you haven't read yet (this browser). */
export function useUnreadAttention(n?: Notifications) {
  const read = useReadNotices()
  const reminder = reminderKey(dateIn(new Date(), useZone()))
  return attentionKeys(n, noticeKey, reminder).filter((k) => !read.has(k)).length
}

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

type Item = { draft: DraftRow; kind: NoticeKind; key: string }

/**
 * The notification center (DESIGN.md §2, FR-35, FR-36, FR-42; redesigned 30 Nov 2026 after
 * the owner's reference): All or Unread, Mark all as read, then Today (the check-in
 * reminder), Needs attention, Upcoming (the next week) and Completed (the last day), and
 * Notification settings at the foot. Built from GET /me/notifications and GET /drafts;
 * "read" is remembered in this browser only. Nothing is posted without a click (rule 4).
 */
export function NotificationsPanel() {
  const now = useNow()
  const zone = useZone()
  // The lists' window is fixed when the panel opens, so the queries don't restart each minute.
  const [range] = useState(() => {
    const from = new Date()
    const to = new Date(from.getTime() + UPCOMING_DAYS * 86_400_000)
    return { scheduled_from: from.toISOString(), scheduled_to: to.toISOString() }
  })
  const notifications = useNotifications()
  const ahead = useDrafts({ status: 'approved', ...range })
  const posted = useDrafts({ status: 'published' })
  const read = useReadNotices()
  const [view, setView] = useState<'all' | 'unread'>('all')
  const [said, setSaid] = useState('')
  const [showAll, setShowAll] = useState(false)

  const n = notifications.data
  const groups = groupNotices(n, ahead.data?.items ?? [], posted.data?.items ?? [], now)
  const withKey = (draft: DraftRow, kind: NoticeKind): Item => ({
    draft,
    kind,
    key: noticeKey(draft, kind),
  })
  const attention = groups.attention.map((a) => withKey(a.draft, a.kind))
  const upcoming = groups.upcoming.map((d) => withKey(d, 'upcoming'))
  const completed = groups.completed.map((d) => withKey(d, 'completed'))
  const reminder = n?.checkin_reminder ? reminderKey(dateIn(now, zone)) : null
  const allKeys = [
    ...(reminder ? [reminder] : []),
    ...[...attention, ...upcoming, ...completed].map((i) => i.key),
  ]
  const unreadKeys = allKeys.filter((k) => !read.has(k))
  const show = (items: Item[]) =>
    view === 'unread' ? items.filter((i) => !read.has(i.key)) : items
  const showReminder = reminder && (view === 'all' || !read.has(reminder))
  const shown = { attention: show(attention), upcoming: show(upcoming), completed: show(completed) }
  const nothing =
    !showReminder && !shown.attention.length && !shown.upcoming.length && !shown.completed.length

  const card = (i: Item) => (
    <NotificationCard
      key={i.key}
      draft={i.draft}
      kind={i.kind}
      now={now}
      read={read.has(i.key)}
      onDone={setSaid}
    />
  )

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2 border-b border-line px-5 py-3">
        <div role="group" aria-label="Show" className="flex gap-1 rounded-full bg-sunken p-1">
          {(
            [
              ['all', 'All', allKeys.length],
              ['unread', 'Unread', unreadKeys.length],
            ] as const
          ).map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
              data-compact
              className={cn(
                'inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-sm transition-colors duration-(--duration) ease-(--ease)',
                view === id
                  ? 'bg-surface font-semibold text-ink shadow-composer'
                  : 'text-muted hover:text-ink',
              )}
            >
              {label} <span className="tabular-nums">({count})</span>
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={!unreadKeys.length}
          onClick={() => {
            markRead(unreadKeys)
            setSaid('Marked everything as read.')
          }}
          className={cn(ghost, 'ml-auto min-h-9 px-2.5 text-ink')}
        >
          <Icon name="check" className="size-4" />
          Mark all as read
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5">
        <p aria-live="polite" className={cn('mb-4 text-sm text-muted', !said && 'sr-only')}>
          {said}
        </p>
        {notifications.isPending ? (
          <div aria-busy="true" aria-label="Loading notifications" className="flex flex-col gap-3">
            {[0, 1].map((i) => (
              <div key={i} className="flex gap-3 rounded-panel border border-line p-4">
                <span className="size-9 flex-none rounded-full bg-sunken" />
                <span className="flex-1">
                  <span className="block h-3 w-1/3 rounded-full bg-sunken" />
                  <span className="mt-3 block h-3 w-11/12 rounded-full bg-sunken" />
                  <span className="mt-2 block h-3 w-1/2 rounded-full bg-sunken" />
                </span>
              </div>
            ))}
          </div>
        ) : notifications.isError ? (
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
        ) : nothing ? (
          <div className="flex flex-col items-center px-4 py-12 text-center">
            <span className="grid size-10 place-items-center rounded-full bg-sunken text-muted">
              <Icon name="check" />
            </span>
            <p className="mt-4 font-semibold">
              {view === 'unread' && allKeys.length ? 'Nothing unread' : "You're all caught up"}
            </p>
            <p className="mt-1 max-w-64 text-sm text-balance text-muted">
              Posts that need you show up here. Nothing goes out without your click.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-7">
            {showReminder && (
              <Group id="notice-today" icon="chat" title="Today">
                <li className="flex items-center gap-3 rounded-panel border border-line p-4 text-sm">
                  <p className="min-w-0 flex-1">You haven't written today's check-in.</p>
                  <SheetClose asChild>
                    <Link
                      to="/"
                      onClick={() => markRead([reminder])}
                      className={cn(primary, 'min-h-9 px-3.5')}
                      data-button
                    >
                      Write it
                    </Link>
                  </SheetClose>
                </li>
              </Group>
            )}
            {shown.attention.length > 0 && (
              <Group
                id="notice-attention"
                icon="alert"
                title="Needs attention"
                count={shown.attention.length}
              >
                {shown.attention.map(card)}
              </Group>
            )}
            {shown.upcoming.length > 0 && (
              <Group
                id="notice-upcoming"
                icon="clock"
                title="Upcoming"
                count={shown.upcoming.length}
              >
                {(showAll ? shown.upcoming : shown.upcoming.slice(0, FOLD)).map(card)}
                {shown.upcoming.length > FOLD && (
                  <li>
                    <button
                      type="button"
                      aria-expanded={showAll}
                      onClick={() => setShowAll(!showAll)}
                      className={cn(ghost, '-ml-3')}
                    >
                      {showAll ? 'Show fewer' : `Show ${shown.upcoming.length - FOLD} more`}
                    </button>
                  </li>
                )}
              </Group>
            )}
            {shown.completed.length > 0 && (
              <Group
                id="notice-completed"
                icon="check"
                title="Completed"
                count={shown.completed.length}
                hint="Last 24 hours"
              >
                {shown.completed.map(card)}
              </Group>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-line px-3 py-2">
        <SheetClose asChild>
          <Link
            to="/profile?tab=audience&section=reminders"
            className={cn(ghost, 'w-full justify-start text-ink')}
            data-button
          >
            <Icon name="sliders" className="size-4" />
            Notification settings
          </Link>
        </SheetClose>
      </div>
    </div>
  )
}

function Group({
  id,
  icon,
  title,
  count,
  hint,
  children,
}: {
  id: string
  icon: IconName
  title: string
  count?: number
  hint?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="flex items-center gap-2 text-sm font-semibold">
        <Icon name={icon} className="size-4 text-muted" />
        {title}
        {count !== undefined && (
          <span className="font-normal text-muted tabular-nums">({count})</span>
        )}
        {hint && <span className="ml-auto text-xs font-normal text-muted">{hint}</span>}
      </h3>
      <ul className="mt-3 flex flex-col gap-2.5">{children}</ul>
    </section>
  )
}
