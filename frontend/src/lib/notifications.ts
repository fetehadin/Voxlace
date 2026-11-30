import type { DraftRow, Notifications } from '../api/types'
import { dateIn } from './time'

/** What a notification card is about, which decides its status word and its actions. */
export type NoticeKind = 'failed' | 'missed' | 'due' | 'upcoming' | 'completed'

/** How far ahead Upcoming looks, and how far back Completed does. */
export const UPCOMING_DAYS = 7
export const COMPLETED_HOURS = 24

/**
 * The panel's groups (DESIGN.md §2, 30 Nov 2026), from real data only:
 * - needs attention: bot failures first (the only red), then missed, then due now, each oldest
 *   time first, so the latest-late is on top within its kind;
 * - upcoming: approved posts later than due (the next week), soonest first, never one that is
 *   already in needs attention;
 * - completed: posted in the last day, newest first.
 */
export function groupNotices(
  n: Notifications | undefined,
  approvedAhead: DraftRow[],
  posted: DraftRow[],
  now: Date,
) {
  const missed = n?.missed ?? []
  const due = n?.due ?? []
  const byTime = (a: DraftRow, b: DraftRow) =>
    (a.scheduled_for ?? '').localeCompare(b.scheduled_for ?? '')
  const attention: Array<{ draft: DraftRow; kind: NoticeKind }> = [
    ...missed
      .filter((d) => d.bot_error)
      .sort(byTime)
      .map((draft) => ({ draft, kind: 'failed' as const })),
    ...missed
      .filter((d) => !d.bot_error)
      .sort(byTime)
      .map((draft) => ({ draft, kind: 'missed' as const })),
    ...[...due].sort(byTime).map((draft) => ({ draft, kind: 'due' as const })),
  ]
  const taken = new Set(attention.map((a) => a.draft.id))
  const upcoming = approvedAhead
    .filter((d) => d.scheduled_for && !taken.has(d.id) && !d.bot_error)
    .filter((d) => Date.parse(d.scheduled_for!) > now.getTime())
    .sort(byTime)
  const since = now.getTime() - COMPLETED_HOURS * 3_600_000
  const completed = posted
    .filter((d) => d.published_at && Date.parse(d.published_at) >= since)
    .sort((a, b) => b.published_at!.localeCompare(a.published_at!))
  return { attention, upcoming, completed }
}

/**
 * How late a post is, in words, from its planned time and now: "Due in 5 min", "Due now",
 * "12 min late", "2 h 5 min late", "3 days late". Empty without a time.
 */
export function lateness(scheduledFor: string | null, now: Date): string {
  if (!scheduledFor) return ''
  const minutes = Math.round((now.getTime() - Date.parse(scheduledFor)) / 60_000)
  if (Number.isNaN(minutes)) return ''
  if (minutes < 0) return `Due in ${-minutes} min`
  if (minutes < 1) return 'Due now'
  if (minutes < 60) return `${minutes} min late`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) {
    const rest = minutes % 60
    return rest ? `${hours} h ${rest} min late` : `${hours} h late`
  }
  const days = Math.floor(hours / 24)
  return days === 1 ? '1 day late' : `${days} days late`
}

/**
 * A planned time in words on the user's clock: "today at 15:00", "tomorrow at 09:00",
 * "on Wed at 16:49" within the week, "on 12 Dec at 10:00" after that.
 */
export function dayPhrase(iso: string, timeZone: string | undefined, now: Date): string {
  const when = new Date(iso)
  if (Number.isNaN(when.getTime())) return ''
  const fmt = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...o, timeZone }).format(when)
  const time = fmt({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const days = Math.round(
    (Date.parse(dateIn(when, timeZone)) - Date.parse(dateIn(now, timeZone))) / 86_400_000,
  )
  if (days === 0) return `today at ${time}`
  if (days === 1) return `tomorrow at ${time}`
  if (days > 1 && days < 7) return `on ${fmt({ weekday: 'short' })} at ${time}`
  return `on ${fmt({ day: 'numeric', month: 'short' })} at ${time}`
}

/** The keys of everything that needs action: what the bell counts (reminder, missed, due). */
export function attentionKeys(
  n: Notifications | undefined,
  key: (d: DraftRow, kind: NoticeKind) => string,
  reminder: string,
): string[] {
  if (!n) return []
  return [
    ...(n.checkin_reminder ? [reminder] : []),
    ...n.missed.map((d) => key(d, d.bot_error ? 'failed' : 'missed')),
    ...n.due.map((d) => key(d, 'due')),
  ]
}
