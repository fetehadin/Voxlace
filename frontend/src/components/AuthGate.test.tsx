import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, vi } from 'vitest'
import { api, ApiError } from '../api/client'
import type { Me } from '../api/me'
import { AuthGate } from './AuthGate'

const auth = vi.hoisted(() => ({ supabase: null as unknown }))
vi.mock('../lib/auth', () => ({
  get supabase() {
    return auth.supabase
  },
  accessToken: async () => null,
}))
vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

const fakeSupabase = (session: unknown) => ({
  auth: {
    getSession: async () => ({ data: { session } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    signOut: vi.fn(),
  },
})
const me = (over: Partial<Me> = {}): Me => ({
  id: 'u1',
  email: 'sam@x.test',
  admitted: true,
  privacy_accepted: true,
  ...over,
})

beforeEach(() => {
  vi.clearAllMocks()
  auth.supabase = null
})

function renderGate(path = '/') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<p>Login page</p>} />
          <Route path="/" element={<AuthGate>The app</AuthGate>} />
          <Route path="/calendar" element={<AuthGate>The calendar</AuthGate>} />
          <Route path="/try" element={<AuthGate>The app</AuthGate>} />
          <Route path="/chat/:id" element={<p>The saved chat</p>} />
          <Route path="/welcome" element={<AuthGate>How it works</AuthGate>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('local development without Supabase goes straight in', async () => {
  vi.mocked(api).mockResolvedValue(me())
  renderGate()
  expect(await screen.findByText('The app')).toBeInTheDocument()
})

test('logged out, / is the homepage and /try is the guest box (FR-50, FR-47)', async () => {
  auth.supabase = fakeSupabase(null)
  renderGate()
  expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
    'Drafts in your voice.',
  )
  cleanup()
  renderGate('/try')
  expect(await screen.findByLabelText('What did you do today?')).toBeInTheDocument()
  expect(api).not.toHaveBeenCalled()
})

test('logged out, any other page goes to the login page', async () => {
  auth.supabase = fakeSupabase(null)
  renderGate('/calendar')
  expect(await screen.findByText('Login page')).toBeInTheDocument()
})

test("after login, the guest's drafts are saved into the account once and opened", async () => {
  localStorage.setItem(
    'voxlace-guest',
    JSON.stringify({ topic: 'Shipped', drafts: [{ platform: 'x', text: 'Hi', receipt: 'r1' }] }),
  )
  auth.supabase = fakeSupabase({ access_token: 't' })
  vi.mocked(api).mockImplementation(async (path) =>
    path === '/me' ? me() : ({ id: 't9' } as never),
  )
  renderGate()
  expect(await screen.findByText('The saved chat')).toBeInTheDocument()
  expect(api).toHaveBeenCalledWith(
    '/threads/claim',
    expect.objectContaining({ body: JSON.stringify({ receipts: ['r1'] }) }),
  )
  expect(localStorage.getItem('voxlace-guest')).toBeNull()
})

test('a new person enters an invite, then accepts the privacy notice, then gets in', async () => {
  auth.supabase = fakeSupabase({ access_token: 't' })
  localStorage.setItem('voxlace-welcomed:u1', '1') // the intro after privacy has its own test
  vi.mocked(api)
    .mockResolvedValueOnce(me({ admitted: false, privacy_accepted: false })) // GET /me
    .mockRejectedValueOnce(new ApiError(400, 'invalid_invite', "That invite code isn't valid."))
    .mockResolvedValueOnce(me({ privacy_accepted: false })) // POST /me/invite
    .mockResolvedValueOnce(me()) // POST /me/privacy-accept
    .mockResolvedValueOnce(me()) // GET /me again: the intro check reads it
  renderGate()

  const code = await screen.findByLabelText('Invite code')
  await userEvent.type(code, 'nope')
  await userEvent.click(screen.getByRole('button', { name: 'Join Voxlace' }))
  expect(await screen.findByRole('alert')).toHaveTextContent("isn't valid")

  await userEvent.clear(code)
  await userEvent.type(code, 'VX-ABC')
  await userEvent.click(screen.getByRole('button', { name: 'Join Voxlace' }))
  await userEvent.click(await screen.findByRole('button', { name: 'I understand, continue' }))
  expect(await screen.findByText('The app')).toBeInTheDocument()
  expect(vi.mocked(api).mock.calls.map((c) => c[0])).toEqual([
    '/me',
    '/me/invite',
    '/me/invite',
    '/me/privacy-accept',
    '/me',
  ])
})

test('says what to set up when the API wants a login but the app has none', async () => {
  vi.mocked(api).mockRejectedValue(new ApiError(401, 'not_logged_in', 'Log in to continue.'))
  renderGate()
  expect(await screen.findByRole('alert')).toHaveTextContent('SUPABASE_PUBLISHABLE_KEY')
})

test('a failed save keeps the guest drafts for next time, unless they can never be saved', async () => {
  const stored = JSON.stringify({
    topic: 'T',
    drafts: [{ platform: 'x', text: 'Hi', receipt: 'r1' }],
  })
  localStorage.setItem('voxlace-guest', stored)
  auth.supabase = fakeSupabase({ access_token: 't' })
  vi.mocked(api).mockImplementation(async (path) => {
    if (path === '/me') return me()
    throw new ApiError(0, 'network_error', 'Offline')
  })
  const first = renderGate()
  expect(await screen.findByText('The app')).toBeInTheDocument()
  expect(localStorage.getItem('voxlace-guest')).toBe(stored)
  first.unmount()

  vi.mocked(api).mockImplementation(async (path) => {
    if (path === '/me') return me()
    throw new ApiError(400, 'invalid_receipt', 'Too old')
  })
  renderGate()
  expect(await screen.findByText('The app')).toBeInTheDocument()
  expect(localStorage.getItem('voxlace-guest')).toBeNull()
})

test('a suspended account sees why, and nothing of the app (FR-57)', async () => {
  vi.mocked(api).mockResolvedValue(me({ suspended_until: '9999-12-31T00:00:00Z' }))
  renderGate()
  expect(await screen.findByRole('heading', { name: 'Your account is suspended' })).toBeVisible()
  expect(screen.getByText(/Suspended until lifted/)).toBeVisible()
  expect(screen.queryByText('The app')).not.toBeInTheDocument()
})

test('a suspension that has ended lets them back in', async () => {
  localStorage.clear()
  vi.mocked(api).mockImplementation(async (path) => {
    if (path === '/me') return me({ suspended_until: '2020-01-01T00:00:00Z' })
    if (path === '/profile') return { role: '' } as never
    if (path === '/threads') return { items: [{ id: 't1' }] } as never
    throw new Error(`unexpected ${path}`)
  })
  renderGate()
  expect(await screen.findByText('The app')).toBeInTheDocument()
})

test('a new account sees How Voxlace works once, then the app (§4.5, 7 Dec 2026)', async () => {
  localStorage.clear()
  vi.mocked(api).mockImplementation(async (path) => {
    if (path === '/me') return me()
    if (path === '/profile') return { role: '' } as never
    if (path === '/threads') return { items: [] } as never
    throw new Error(`unexpected ${path}`)
  })
  const first = renderGate()
  expect(await screen.findByText('How it works')).toBeInTheDocument()
  first.unmount()

  // Seen in this browser (the intro remembers it when finished or skipped): straight in.
  localStorage.setItem('voxlace-welcomed:u1', '1')
  renderGate()
  expect(await screen.findByText('The app')).toBeInTheDocument()
})

test('an account in use (it has chats) never sees the intro', async () => {
  localStorage.clear()
  vi.mocked(api).mockImplementation(async (path) => {
    if (path === '/me') return me()
    if (path === '/profile') return { role: '' } as never
    if (path === '/threads') return { items: [{ id: 't1' }] } as never
    throw new Error(`unexpected ${path}`)
  })
  renderGate()
  expect(await screen.findByText('The app')).toBeInTheDocument()
})

test('a guest who signs up sees the intro first, then their drafts open (critique F1)', async () => {
  localStorage.clear()
  localStorage.setItem(
    'voxlace-guest',
    JSON.stringify({
      topic: 'Fixed sign-up',
      drafts: [{ platform: 'x', text: 'Hi', receipt: 'r1' }],
    }),
  )
  vi.mocked(api).mockImplementation(async (path) => {
    if (path === '/me') return me()
    if (path === '/profile') return { role: '' } as never
    if (path === '/threads') return { items: [] } as never
    if (path === '/threads/claim') return { id: 't9' } as never
    throw new Error(`unexpected ${path}`)
  })
  const first = renderGate()
  expect(await screen.findByText('How it works')).toBeInTheDocument()
  expect(api).not.toHaveBeenCalledWith('/threads/claim', expect.anything())
  first.unmount()

  // Finished or skipped: back in the app, the drafts move in and open.
  localStorage.setItem('voxlace-welcomed:u1', '1')
  renderGate()
  expect(await screen.findByText('The saved chat')).toBeInTheDocument()
})
