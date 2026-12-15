import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, json } from './client'
import type { FeedbackKind, FeedbackStatus } from './feedback'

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

/** Unexpected server errors (GET /admin/errors): where they happened, never their message. */
export type AdminErrorKind = {
  error_type: string
  location: string
  count: number
  last_at: string
}
export type AdminError = {
  request_id: string
  method: string
  route: string
  status: number
  error_type: string
  location: string
  created_at: string
}
export type AdminErrors = {
  days: number
  total: number
  daily: { day: string; errors: number }[]
  kinds: AdminErrorKind[]
  recent: AdminError[]
}

export const useAdminErrors = (days = 14) =>
  useQuery({
    queryKey: ['admin', 'errors', days],
    queryFn: () => api<AdminErrors>(`/admin/errors?days=${days}`),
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

/** GET /admin/users: newest first, `q` searches the email. */
export type AdminUserRow = {
  id: string
  email: string
  created_at: string
  last_active: string | null
  drafts: number
  posted: number
  role: AdminRole | null
  suspended_until: string | null
}

/** GET /admin/users/{id}: one person's counts, never their words. */
export type AdminUser = Omit<AdminUserRow, 'drafts' | 'posted'> & {
  timezone: string
  active_days_30d: number
  chats: number
  checkins: number
  posts: number
  drafts: number
  posted: number
  drafts_7d: number
  posted_7d: number
  ai_calls_30d: number
  telegram: boolean
  github: boolean
}

export type SuspendFor = '1d' | '7d' | '30d' | 'forever'

export const useAdminUsers = (q: string) =>
  useQuery({
    queryKey: ['admin', 'users', q],
    queryFn: () =>
      api<{ users: AdminUserRow[]; total: number }>(
        `/admin/users?limit=200${q ? `&q=${encodeURIComponent(q)}` : ''}`,
      ),
    placeholderData: keepPreviousData,
  })

export const useAdminUser = (id: string) =>
  useQuery({ queryKey: ['admin', 'user', id], queryFn: () => api<AdminUser>(`/admin/users/${id}`) })

/** Role, suspend and lift: each answers the person as they are now. Super admins only. */
function useUserAction<I>(id: string, fn: (input: I) => Promise<AdminUser>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (u) => {
      client.setQueryData(['admin', 'user', id], u)
      void client.invalidateQueries({ queryKey: ['admin', 'users'] })
      void client.invalidateQueries({ queryKey: ['admin', 'audit'] })
      void client.invalidateQueries({ queryKey: ['admin', 'overview'] })
    },
  })
}

export const useSetRole = (id: string) =>
  useUserAction(id, (role: AdminRole | null) =>
    api<AdminUser>(`/admin/users/${id}/role`, json('PUT', { role })),
  )

export const useSuspend = (id: string) =>
  useUserAction(id, (duration: SuspendFor) =>
    api<AdminUser>(`/admin/users/${id}/suspend`, json('POST', { duration })),
  )

export const useLiftSuspension = (id: string) =>
  useUserAction(id, (_: void) => api<AdminUser>(`/admin/users/${id}/suspend`, { method: 'DELETE' }))

export function useDeleteUser(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<null>(`/admin/users/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      client.removeQueries({ queryKey: ['admin', 'user', id] })
      void client.invalidateQueries({ queryKey: ['admin'] })
    },
  })
}

/** "Until I lift it" is stored as the last day of year 9999. */
export const untilLifted = (iso: string) => new Date(iso).getUTCFullYear() >= 9999

/** FR-64: the feedback inbox. Any admin may answer. */
export type AdminFeedback = {
  id: string
  user_id: string
  email: string
  kind: FeedbackKind
  message: string
  page: string | null
  status: FeedbackStatus
  reply: string | null
  replied_at: string | null
  created_at: string
}

export const useFeedbackCounts = (enabled = true) =>
  useQuery({
    queryKey: ['admin', 'feedback-counts'],
    queryFn: () => api<{ new: number; open: number }>('/admin/feedback/counts'),
    enabled,
  })

export const useAdminFeedback = (status: FeedbackStatus | 'all') =>
  useQuery({
    queryKey: ['admin', 'feedback', status],
    queryFn: () =>
      api<{ items: AdminFeedback[]; total: number }>(
        `/admin/feedback${status === 'all' ? '' : `?status=${status}`}`,
      ),
  })

export function useUpdateFeedback() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...b }: { id: string; status: FeedbackStatus; reply?: string }) =>
      api<AdminFeedback>(`/admin/feedback/${id}`, json('PATCH', b)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['admin', 'feedback'] })
      void client.invalidateQueries({ queryKey: ['admin', 'feedback-counts'] })
      void client.invalidateQueries({ queryKey: ['admin', 'audit'] })
    },
  })
}

/** GET /admin/ai: the AI's last days from `ai_calls`, numbers only (FR-57). */
export type AdminAI = {
  days: number
  calls: number
  failed: number
  people: number
  guest_calls: number
  own_key_calls: number
  daily: { day: string; calls: number; failed: number }[]
  models: {
    provider: string
    model: string
    calls: number
    failed: number
    median_ms: number | null
    p95_ms: number | null
    tokens_in: number
    tokens_out: number
  }[]
  purposes: { purpose: string; calls: number; failed: number }[]
  errors: { error: string; calls: number }[]
}

export const useAdminAI = (days: number) =>
  useQuery({
    queryKey: ['admin', 'ai', days],
    queryFn: () => api<AdminAI>(`/admin/ai?days=${days}`),
  })
