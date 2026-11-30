import {
  dateIn,
  formatEdited,
  localToUtc,
  fromLocalInput,
  localDate,
  nextDays,
  startOfLocalDay,
  toLocalInput,
} from './time'

test('a local input round-trips through UTC', () => {
  const iso = fromLocalInput('2026-10-23T18:00')
  expect(iso.endsWith('Z')).toBe(true)
  expect(toLocalInput(iso)).toBe('2026-10-23T18:00')
})

test("today's start is local midnight", () => {
  const start = new Date(startOfLocalDay(new Date(2026, 9, 22, 15, 30)))
  expect([start.getHours(), start.getMinutes(), start.getDate()]).toEqual([0, 0, 22])
})

test('the local date has no zone', () => {
  expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
})

test('nextDays starts today on the user’s clock and labels the first two', () => {
  // 23:30 UTC on 2 Nov is already 3 Nov in Addis Ababa (UTC+3).
  const now = new Date('2026-11-02T23:30:00Z')
  const days = nextDays(3, 'Africa/Addis_Ababa', now)
  expect(days.map((d) => d.date)).toEqual(['2026-11-03', '2026-11-04', '2026-11-05'])
  expect(days.slice(0, 2).map((d) => d.label)).toEqual(['Today', 'Tomorrow'])
  expect(dateIn('2026-11-02T23:30:00Z', 'UTC')).toBe('2026-11-02')
})

test('localToUtc uses the offset of the chosen local time, also across a DST change', () => {
  expect(localToUtc('2026-11-04', '18:00', 'Africa/Addis_Ababa')).toBe('2026-11-04T15:00:00.000Z')
  // New York leaves DST at 02:00 on 1 Nov 2026: 03:00 that day is EST (UTC-5).
  expect(localToUtc('2026-11-01', '03:00', 'America/New_York')).toBe('2026-11-01T08:00:00.000Z')
  expect(localToUtc('2026-10-31', '12:00', 'America/New_York')).toBe('2026-10-31T16:00:00.000Z')
})

test('formatEdited is short and uses the user’s clock, not UTC', () => {
  const zone = 'Africa/Addis_Ababa' // UTC+3
  const now = new Date('2026-11-30T10:00:00Z') // Mon 30 Nov, 13:00 in Addis
  expect(formatEdited('2026-11-30T08:05:00Z', zone, now)).toBe('11:05')
  // 22:30 UTC on the 29th is already 01:30 on the 30th in Addis: still today.
  expect(formatEdited('2026-11-29T22:30:00Z', zone, now)).toBe('01:30')
  expect(formatEdited('2026-11-29T12:00:00Z', zone, now)).toBe('Yesterday')
  expect(formatEdited('2026-11-26T12:00:00Z', zone, now)).toBe('Thu')
  expect(formatEdited('2026-11-12T12:00:00Z', zone, now)).toBe('12 Nov')
  expect(formatEdited('2025-11-12T12:00:00Z', zone, now)).toBe('12 Nov 2025')
  expect(formatEdited('', zone, now)).toBe('')
  expect(formatEdited('not a date', zone, now)).toBe('')
})
