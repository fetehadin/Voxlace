import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, vi } from 'vitest'
import {
  adminAI,
  adminAudit,
  adminErrors,
  adminFeedback,
  adminOverview,
} from '../../api/mocks/admin'
import { calls, routeApi, sent } from '../../test/fakeApi'
import { AdminLayout } from './AdminLayout'
import { AITab } from './AITab'
import { AuditTab } from './AuditTab'
import { FeedbackTab } from './FeedbackTab'
import { OverviewTab } from './OverviewTab'
import { SystemTab } from './SystemTab'
import { UserPage } from './UserPage'
import { UsersTab } from './UsersTab'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

let role: 'admin' | 'super' | null = 'admin'
let errors = adminErrors
const row = {
  id: 'u2',
  email: 'tester@example.com',
  created_at: '2026-11-20T10:00:00Z',
  last_active: '2026-12-05',
  drafts: 9,
  posted: 4,
  role: null,
  suspended_until: '2099-01-01T00:00:00Z',
}
let person = {
  ...row,
  suspended_until: null as string | null,
  role: null as 'admin' | 'super' | null,
  timezone: 'Africa/Addis_Ababa',
  active_days_30d: 6,
  chats: 5,
  checkins: 3,
  posts: 120,
  drafts_7d: 4,
  posted_7d: 2,
  ai_calls_30d: 80,
  telegram: true,
  github: false,
}

beforeEach(() => {
  role = 'admin'
  errors = adminErrors
  person = { ...person, suspended_until: null, role: null }
  routeApi({
    'GET /me': () => ({
      id: 'u1',
      email: 'a@example.com',
      admitted: true,
      privacy_accepted: true,
      timezone: 'UTC',
      admin_role: role,
    }),
    'GET /admin/overview': () => adminOverview,
    'GET /admin/ai': () => adminAI(14),
    'GET /admin/audit': () => ({ entries: adminAudit, next_before: null }),
    'GET /admin/users': () => ({ users: [row], total: 1 }),
    'GET /admin/feedback/counts': () => ({ new: 2, open: 3 }),
    'GET /admin/feedback': () => ({ items: adminFeedback, total: 2 }),
    'PATCH /admin/feedback/:id': (b) => ({ ...adminFeedback[0], ...(b as object) }),
    'GET /admin/users/:id': () => person,
    'POST /admin/users/:id/suspend': () => {
      person = { ...person, suspended_until: '2099-12-14T10:00:00Z' }
      return person
    },
    'PUT /admin/users/:id/role': (b) => {
      person = { ...person, role: (b as { role: 'admin' | null }).role }
      return person
    },
    'GET /admin/errors': () => errors,
    'GET /admin/system': () => ({
      groups: [
        {
          title: 'AI',
          checks: [
            { label: 'Gemini key', ok: false, value: 'Not set', hint: 'GEMINI_API_KEY' },
            { label: 'Groq key (backup)', ok: true, value: 'Set', hint: 'GROQ_API_KEY' },
          ],
        },
      ],
    }),
  })
})

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<OverviewTab />} />
            <Route path="audit" element={<AuditTab />} />
            <Route path="system" element={<SystemTab />} />
            <Route path="users" element={<UsersTab />} />
            <Route path="feedback" element={<FeedbackTab />} />
            <Route path="ai" element={<AITab />} />
            <Route path="users/:id" element={<UserPage />} />
          </Route>
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

test('the admin area does not exist for anyone else', async () => {
  role = null
  renderAt('/admin')
  expect(await screen.findByRole('heading', { name: "That page doesn't exist" })).toBeVisible()
  expect(screen.queryByRole('navigation', { name: 'Admin' })).not.toBeInTheDocument()
})

test('the overview shows people, coming back, what was made and how it runs', async () => {
  renderAt('/admin')
  const people = await screen.findByRole('region', { name: 'People' })
  expect(within(people).getByText('accounts').previousSibling).toHaveTextContent('14')
  expect(within(people).getByText('3 new this week')).toBeVisible()

  const back = screen.getByRole('region', { name: 'Coming back' })
  expect(within(back).getByText('43%')).toBeVisible() // 3 of 7
  expect(within(back).getByText('31%')).toBeVisible() // 38 of 122 drafts posted
  expect(screen.getByText('X 92 · LinkedIn 70 · Telegram 52')).toBeVisible()
  expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByText('Admin', { selector: 'span' })).toBeVisible()
})

test('a chart says its numbers in words and as a table', async () => {
  renderAt('/admin')
  const chart = await screen.findByRole('img', { name: /People using Voxlace each day/ })
  expect(chart.getAttribute('aria-label')).toMatch(/people today\.$/)
  const user = userEvent.setup()
  await user.click(screen.getAllByText('Show as a table')[0])
  expect(screen.getAllByRole('row').length).toBeGreaterThan(30)
})

test('the audit log names the action and the account', async () => {
  renderAt('/admin/audit')
  expect(await screen.findByText('Gave admin access (super admin)')).toBeVisible()
  expect(screen.getByText('tester@example.com')).toBeVisible()
})

test('system says a missing setting in words, not colour alone', async () => {
  renderAt('/admin/system')
  const ai = await screen.findByRole('region', { name: 'AI' })
  expect(within(ai).getByText('Not set')).toBeVisible()
  expect(within(ai).getByText('(needs attention)')).toBeInTheDocument()
  expect(within(ai).getByText('Set')).toBeVisible()
})

test('system lists server errors by the reference the user saw, never their message', async () => {
  renderAt('/admin/system')
  const panel = await screen.findByRole('region', { name: 'Errors' })
  expect(await within(panel).findByText('2 errors in the last 14 days, 2 today')).toBeVisible()
  expect(within(panel).getAllByText('app/services/scheduling.py:212 in pick_hour')[0]).toBeVisible()
  expect(within(panel).getByText('3f9c2a7b1d04')).toBeVisible()
})

test('system says plainly when there were no errors', async () => {
  errors = { ...adminErrors, total: 0, kinds: [], recent: [] }
  renderAt('/admin/system')
  const panel = await screen.findByRole('region', { name: 'Errors' })
  expect(await within(panel).findByText('No server errors in the last 14 days.')).toBeVisible()
})

test('users lists each account with its counts and badges', async () => {
  renderAt('/admin/users')
  const link = await screen.findByRole('link', { name: 'tester@example.com' })
  expect(link).toHaveAttribute('href', '/admin/users/u2')
  expect(screen.getByText('Suspended')).toBeVisible()
  expect(screen.getByText('1 account')).toBeVisible()
})

test('a regular admin sees the counts but no actions', async () => {
  renderAt('/admin/users/u2')
  expect(await screen.findByText('Their own posts')).toBeVisible()
  expect(
    screen.getByText('Only a super admin can suspend, delete or change admin access.'),
  ).toBeVisible()
  expect(screen.queryByRole('button', { name: 'Suspend…' })).not.toBeInTheDocument()
})

test('a super admin suspends for a chosen time and gives admin access after asking', async () => {
  role = 'super'
  const user = userEvent.setup()
  renderAt('/admin/users/u2')
  await user.click(await screen.findByRole('button', { name: 'Suspend…' }))
  await user.click(screen.getByRole('button', { name: '30 days' }))
  await user.click(screen.getByRole('button', { name: 'Suspend' }))
  expect(sent('POST /admin/users/u2/suspend')).toEqual([{ duration: '30d' }])
  expect(await screen.findByRole('button', { name: 'Lift suspension' })).toBeVisible()

  await user.click(screen.getByRole('button', { name: 'Make admin' }))
  expect(screen.getByRole('dialog', { name: 'Make tester@example.com an admin?' })).toBeVisible()
  await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Make admin' }))
  expect(sent('PUT /admin/users/u2/role')).toEqual([{ role: 'admin' }])
  // An admin can't be suspended or deleted until their access is removed.
  expect(await screen.findByRole('button', { name: 'Delete…' })).toBeDisabled()
})

test('new feedback shows as a badge, a banner and an inbox where an admin replies', async () => {
  const user = userEvent.setup()
  renderAt('/admin')
  expect(await screen.findByText('2 new pieces of feedback waiting')).toBeVisible()
  expect(screen.getByRole('link', { name: /^Feedback ?2 new$/ })).toBeVisible()
  await user.click(screen.getByRole('link', { name: /Open the inbox/ }))

  expect(await screen.findByText('Approve for tomorrow put it on today on my phone.')).toBeVisible()
  const first = within(screen.getByRole('region', { name: 'Feedback' })).getAllByRole('listitem')[0]
  await user.type(within(first).getByLabelText(/Reply/), 'Fixed, thanks!')
  await user.click(within(first).getByRole('button', { name: 'Send reply' }))
  expect(sent('PATCH /admin/feedback/f1')).toEqual([
    { status: 'resolved', reply: 'Fixed, thanks!' },
  ])
})

test("the AI tab shows calls per model and job, and the errors in the provider's words", async () => {
  renderAt('/admin/ai')
  const models = await screen.findByRole('region', { name: 'By model' })
  expect(within(models).getByText('google:gemini-flash-latest')).toBeVisible()
  expect(within(models).getByText('2.4 s')).toBeVisible()
  const jobs = screen.getByRole('region', { name: 'By job' })
  expect(within(jobs).getByText('Writing drafts')).toBeVisible()
  expect(within(jobs).getByText('Chat titles')).toBeVisible()
  expect(screen.getByText(/429 RESOURCE_EXHAUSTED/)).toBeVisible()
  expect(
    screen.getByRole('img', { name: /AI calls each day: .* in the last 14 days/ }),
  ).toBeVisible()

  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: '30 days' }))
  await vi.waitFor(() => expect(calls()).toContain('GET /admin/ai?days=30'))
  expect(screen.getByRole('link', { name: 'AI' })).toHaveAttribute('aria-current', 'page')
})
