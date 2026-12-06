import { expect, test } from 'vitest'
import { cardIsStale } from './profile'

const now = new Date('2026-12-05T12:00:00Z')

test('a card is stale only after 60 days', () => {
  expect(cardIsStale(null, now)).toBe(false)
  expect(cardIsStale('2026-10-07T12:00:00Z', now)).toBe(false) // 59 days
  expect(cardIsStale('2026-10-05T11:00:00Z', now)).toBe(true)
})
