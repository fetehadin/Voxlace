import { useSyncExternalStore } from 'react'
import type { DraftRow } from '../api/types'
import type { NoticeKind } from './notifications'

/**
 * Which notifications you have read, kept in this browser only (DESIGN.md §2, 30 Nov 2026):
 * the API has no read state, and nothing about a post changes when you read about it. A key
 * includes the post's time, so a post that is missed again after a new time is unread again.
 * Read never hides anything: it only takes the item off Unread and out of the bell's number.
 */
const KEY = 'voxlace-read-notices'
const MAX = 300

export const noticeKey = (draft: DraftRow, kind: NoticeKind) =>
  `${kind}:${draft.id}:${kind === 'completed' ? draft.published_at : draft.scheduled_for}`

/** Today's check-in reminder, once per day on the user's clock. */
export const reminderKey = (day: string) => `reminder:${day}`

const listeners = new Set<() => void>()
let cache: ReadonlySet<string> | null = null

function load(): ReadonlySet<string> {
  if (cache) return cache
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    cache = new Set(Array.isArray(list) ? list.filter((k) => typeof k === 'string') : [])
  } catch {
    cache = new Set()
  }
  return cache
}

function save(next: Set<string>) {
  // Keep the newest keys only, so the list can't grow without end.
  const list = [...next].slice(-MAX)
  cache = new Set(list)
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // private mode: read for this page only
  }
  listeners.forEach((l) => l())
}

export function markRead(keys: string[]) {
  const now = load()
  if (keys.every((k) => now.has(k))) return
  save(new Set([...now, ...keys]))
}

export function markUnread(key: string) {
  const next = new Set(load())
  if (next.delete(key)) save(next)
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  // Another tab marking something read updates this one too.
  const onStorage = (e: StorageEvent) => {
    if (e.key !== KEY) return
    cache = null
    listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

/** The read keys, live: every bell and panel re-renders when one is marked. */
export function useReadNotices(): ReadonlySet<string> {
  return useSyncExternalStore(subscribe, load, load)
}

/** For tests: forget everything. */
export function resetReadNotices() {
  cache = null
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing to forget
  }
}
