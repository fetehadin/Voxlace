import type {
  AdminErrors,
  AdminAI,
  AdminFeedback,
  AdminOverview,
  AuditEntry,
  SystemGroup,
} from '../admin'

/** Plausible admin numbers for `VITE_USE_MOCKS=true` (FR-57). */
const today = new Date()
const daily = Array.from({ length: 30 }, (_, i) => {
  const d = new Date(today.getTime() - (29 - i) * 86_400_000)
  const people = Math.round(3 + i * 0.3 + (i === 9 ? 8 : 0) + (i % 4))
  return {
    day: d.toISOString().slice(0, 10),
    people,
    visits: people * 2,
    signups: i === 9 ? 5 : i % 6 === 0 ? 1 : 0,
  }
})

export const adminOverview: AdminOverview = {
  accounts: 14,
  new_7d: 3,
  active_today: 5,
  active_7d: 9,
  active_30d: 12,
  visits_30d: daily.reduce((n, d) => n + d.visits, 0),
  returning_30d: 8,
  retention_cohort: 7,
  retention_d7: 3,
  chats: 61,
  checkins: 41,
  drafts: 214,
  drafts_by_platform: { x: 92, linkedin: 70, telegram: 52 },
  posted: 73,
  drafts_7d: 122,
  posted_7d: 38,
  ai_calls_today: 318,
  ai_failed_today: 12,
  bot_failed_7d: 1,
  admins: 2,
  daily,
}

export const adminAudit: AuditEntry[] = [
  {
    id: 2,
    admin_email: 'server command',
    action: 'admin.grant',
    target_user: '00000000-0000-4000-8000-000000000002',
    target_email: 'tester@example.com',
    target_exists: true,
    details: { role: 'admin' },
    created_at: new Date(today.getTime() - 3_600_000).toISOString(),
  },
  {
    id: 1,
    admin_email: 'server command',
    action: 'admin.grant',
    target_user: '00000000-0000-4000-8000-000000000001',
    target_email: 'dev@voxlace.local',
    target_exists: true,
    details: { role: 'super' },
    created_at: new Date(today.getTime() - 86_400_000).toISOString(),
  },
]

export const adminSystem: SystemGroup[] = [
  {
    title: 'App',
    checks: [
      { label: 'Environment', ok: null, value: 'development', hint: 'APP_ENV' },
      { label: 'Database answered in', ok: true, value: '14 ms', hint: null },
    ],
  },
  {
    title: 'AI',
    checks: [
      { label: 'Gemini key', ok: true, value: 'Set', hint: 'GEMINI_API_KEY' },
      { label: 'Groq key (backup)', ok: null, value: 'Not set', hint: 'GROQ_API_KEY' },
    ],
  },
]

export const adminFeedback: AdminFeedback[] = [
  {
    id: 'f1',
    user_id: '00000000-0000-4000-8000-000000000002',
    email: 'tester@example.com',
    kind: 'bug',
    message: 'Approve for tomorrow put it on today on my phone.',
    page: '/calendar',
    status: 'new',
    reply: null,
    replied_at: null,
    created_at: new Date(today.getTime() - 2 * 3_600_000).toISOString(),
  },
  {
    id: 'f2',
    user_id: '00000000-0000-4000-8000-000000000003',
    email: 'builder@example.com',
    kind: 'idea',
    message: 'Could the LinkedIn draft keep my line breaks?',
    page: '/chat/abc',
    status: 'new',
    reply: null,
    replied_at: null,
    created_at: new Date(today.getTime() - 26 * 3_600_000).toISOString(),
  },
]

export const adminAI = (n: number): AdminAI => {
  const days = Array.from({ length: n }, (_, i) => {
    const d = new Date(today.getTime() - (n - 1 - i) * 86_400_000)
    return {
      day: d.toISOString().slice(0, 10),
      calls: 20 + ((i * 7) % 15),
      failed: i % 5 === 0 ? 3 : 0,
    }
  })
  const calls = days.reduce((a, d) => a + d.calls, 0)
  const failed = days.reduce((a, d) => a + d.failed, 0)
  return {
    days: n,
    calls,
    failed,
    people: 9,
    guest_calls: Math.round(calls * 0.1),
    own_key_calls: Math.round(calls * 0.2),
    daily: days,
    models: [
      {
        provider: 'google',
        model: 'gemini-flash-latest',
        calls: Math.round(calls * 0.8),
        failed,
        median_ms: 2400,
        p95_ms: 7100,
        tokens_in: calls * 2100,
        tokens_out: calls * 420,
      },
      {
        provider: 'groq',
        model: 'llama-3.3-70b-versatile',
        calls: calls - Math.round(calls * 0.8),
        failed: 0,
        median_ms: 800,
        p95_ms: 1900,
        tokens_in: calls * 400,
        tokens_out: calls * 90,
      },
    ],
    purposes: [
      { purpose: 'draft', calls: Math.round(calls * 0.6), failed },
      { purpose: 'revise', calls: Math.round(calls * 0.25), failed: 0 },
      {
        purpose: 'thread_title',
        calls: calls - Math.round(calls * 0.6) - Math.round(calls * 0.25),
        failed: 0,
      },
    ],
    errors: failed
      ? [{ error: '429 RESOURCE_EXHAUSTED: quota exceeded for model', calls: failed }]
      : [],
  }
}

export const adminErrors: AdminErrors = {
  days: 14,
  total: 2,
  daily: Array.from({ length: 14 }, (_, i) => ({
    day: new Date(Date.UTC(2026, 11, 2 + i)).toISOString().slice(0, 10),
    errors: i === 13 ? 2 : 0,
  })),
  kinds: [
    {
      error_type: 'KeyError',
      location: 'app/services/scheduling.py:212 in pick_hour',
      count: 2,
      last_at: '2026-12-15T09:12:00Z',
    },
  ],
  recent: [
    {
      request_id: '3f9c2a7b1d04',
      method: 'POST',
      route: '/api/v1/drafts/{draft_id}/schedule',
      status: 500,
      error_type: 'KeyError',
      location: 'app/services/scheduling.py:212 in pick_hour',
      created_at: '2026-12-15T09:12:00Z',
    },
  ],
}
