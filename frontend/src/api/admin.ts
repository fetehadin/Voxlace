import { useQuery } from '@tanstack/react-query'
import { api } from './client'

/** FR-57, docs/API.md "Admin". Numbers only, never anyone's posts. Admins only (404 otherwise). */

export type AdminRole = 'admin' | 'super'

/** One UTC day of the last 30. */
export type AdminDay = { day: string; people: number; visits: number; signups: number }

export type AdminOverview = {
  accounts: number
  new_7d: number
  active_today: number
  active_7d: number
  active_30d: number
  visits_30d: number
  returning_30d: number
  retention_cohort: number
  retention_d7: number
  chats: number
  checkins: number
  drafts: number
  drafts_by_platform: Record<string, number>
  posted: number
  drafts_7d: number
  posted_7d: number
  ai_calls_today: number
  ai_failed_today: number
  bot_failed_7d: number
  admins: number
  daily: AdminDay[]
}

export type AuditEntry = {
  id: number
  admin_email: string
  action: string
  target_user: string | null
  target_email: string | null
  target_exists: boolean
  details: Record<string, unknown>
  created_at: string
}

export type SystemCheck = { label: string; ok: boolean | null; value: string; hint: string | null }
export type SystemGroup = { title: string; checks: SystemCheck[] }

export const useAdminOverview = () =>
  useQuery({
    queryKey: ['admin', 'overview'],
    queryFn: () => api<AdminOverview>('/admin/overview'),
  })

export const useAdminAudit = () =>
  useQuery({
    queryKey: ['admin', 'audit'],
    queryFn: () => api<{ entries: AuditEntry[]; next_before: number | null }>('/admin/audit'),
  })

export const useAdminSystem = () =>
  useQuery({
    queryKey: ['admin', 'system'],
    queryFn: () => api<{ groups: SystemGroup[] }>('/admin/system'),
  })

const VISIT_KEY = 'voxlace.visit'

/**
 * POST /me/visit once per browser tab (sessionStorage), so the admin overview can count the
 * people who used Voxlace each day. Nothing about what they did is sent.
 */
export function recordVisitOnce(): void {
  try {
    if (sessionStorage.getItem(VISIT_KEY)) return
    sessionStorage.setItem(VISIT_KEY, '1')
  } catch {
    return // storage blocked: skip counting rather than count every page load
  }
  void api('/me/visit', { method: 'POST' }).catch(() => {})
}
