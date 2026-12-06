import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, vi } from 'vitest'
import { adminAudit, adminOverview } from '../../api/mocks/admin'
import { routeApi } from '../../test/fakeApi'
import { AdminLayout } from './AdminLayout'
import { AuditTab } from './AuditTab'
import { OverviewTab } from './OverviewTab'
import { SystemTab } from './SystemTab'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

let role: 'admin' | 'super' | null = 'admin'

beforeEach(() => {
  role = 'admin'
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
    'GET /admin/audit': () => ({ entries: adminAudit, next_before: null }),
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
