import { expect, test } from 'vitest'
import { fixCount, wordDiff } from './wordDiff'

test('shows each fixed word as removed then added, and counts each fix once', () => {
  const d = wordDiff('I shiped teh importer today.', 'I shipped the importer today.')
  expect(d).toEqual([
    { kind: 'same', text: 'I ' },
    { kind: 'removed', text: 'shiped' },
    { kind: 'added', text: 'shipped' },
    { kind: 'same', text: ' ' },
    { kind: 'removed', text: 'teh' },
    { kind: 'added', text: 'the' },
    { kind: 'same', text: ' importer today.' },
  ])
  expect(fixCount(d)).toBe(2)
  expect(fixCount(wordDiff('teh cat and teh dog', 'the cat and the dog'))).toBe(2)
})

test('the same text has no fixes', () => {
  expect(fixCount(wordDiff('all good', 'all good'))).toBe(0)
})
