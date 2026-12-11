import type { Platform } from '../api/types'
import { PLATFORMS } from './platforms'

const KEY = 'voxlace-platforms'

/**
 * "Which platforms?" remembers the last choice per browser (DESIGN.md §4.1). The first time
 * it's all three, as the homepage promises (7 Dec 2026); a guest's choice on /try carries over.
 */
export function savedPlatforms(): Platform[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown
    const picked = Array.isArray(v) ? PLATFORMS.filter((p) => v.includes(p)) : []
    return picked.length ? picked : [...PLATFORMS]
  } catch {
    return [...PLATFORMS]
  }
}

export function savePlatforms(platforms: Platform[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(platforms))
  } catch {
    // private mode: remembered for this page only
  }
}
