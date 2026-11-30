import { row } from '../test/drafts'
import { dayPhrase, groupNotices, lateness } from './notifications'

const now = new Date('2026-11-30T12:00:00Z')

test('lateness says how late, from the real planned time', () => {
  expect(lateness('2026-11-30T12:05:00Z', now)).toBe('Due in 5 min')
  expect(lateness('2026-11-30T12:00:20Z', now)).toBe('Due now')
  expect(lateness('2026-11-30T11:48:00Z', now)).toBe('12 min late')
  expect(lateness('2026-11-30T10:00:00Z', now)).toBe('2 h late')
  expect(lateness('2026-11-30T09:55:00Z', now)).toBe('2 h 5 min late')
  expect(lateness('2026-11-29T11:00:00Z', now)).toBe('1 day late')
  expect(lateness('2026-11-26T12:00:00Z', now)).toBe('4 days late')
  expect(lateness(null, now)).toBe('')
})

test('groups: failures first, then missed, then due; upcoming and completed from the lists', () => {
  const failed = row({
    id: 'f',
    status: 'approved',
    scheduled_for: '2026-11-30T11:50:00Z',
    bot_error: 'No right to post',
  })
  const missedOld = row({ id: 'm1', status: 'approved', scheduled_for: '2026-11-29T09:00:00Z' })
  const missedNew = row({ id: 'm2', status: 'approved', scheduled_for: '2026-11-30T09:00:00Z' })
  const due = row({ id: 'd', status: 'approved', scheduled_for: '2026-11-30T12:05:00Z' })
  const later = row({ id: 'u2', status: 'approved', scheduled_for: '2026-12-02T09:00:00Z' })
  const soon = row({ id: 'u1', status: 'approved', scheduled_for: '2026-11-30T15:00:00Z' })
  const postedNew = row({ id: 'p2', status: 'published', published_at: '2026-11-30T11:00:00Z' })
  const postedOld = row({ id: 'p1', status: 'published', published_at: '2026-11-30T08:00:00Z' })
  const postedLongAgo = row({ id: 'p0', status: 'published', published_at: '2026-11-28T08:00:00Z' })

  const g = groupNotices(
    { missed: [missedNew, failed, missedOld], due: [due], checkin_reminder: false },
    // The due post is also in the approved list; it must not show twice.
    [later, due, soon],
    [postedOld, postedLongAgo, postedNew],
    now,
  )
  expect(g.attention.map((a) => `${a.kind}:${a.draft.id}`)).toEqual([
    'failed:f',
    'missed:m1',
    'missed:m2',
    'due:d',
  ])
  expect(g.upcoming.map((d) => d.id)).toEqual(['u1', 'u2'])
  expect(g.completed.map((d) => d.id)).toEqual(['p2', 'p1'])
})

test('nothing at all gives empty groups', () => {
  const g = groupNotices(undefined, [], [], now)
  expect(g).toEqual({ attention: [], upcoming: [], completed: [] })
})

test('dayPhrase says when, in words, on the user’s clock', () => {
  const zone = 'Africa/Addis_Ababa' // UTC+3; now is 15:00 there on Mon 30 Nov
  expect(dayPhrase('2026-11-30T14:00:00Z', zone, now)).toBe('today at 17:00')
  // 22:30 UTC on the 30th is already 01:30 on 1 Dec in Addis.
  expect(dayPhrase('2026-11-30T22:30:00Z', zone, now)).toBe('tomorrow at 01:30')
  expect(dayPhrase('2026-12-02T13:49:00Z', zone, now)).toBe('on Wed at 16:49')
  expect(dayPhrase('2026-12-12T07:00:00Z', zone, now)).toBe('on 12 Dec at 10:00')
})
