import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { beforeEach, vi } from 'vitest'
import { routeApi, sent } from '../../test/fakeApi'
import { NewChatPage } from '../Chat/NewChatPage'
import { WelcomePage } from './WelcomePage'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

let role = ''
beforeEach(() => {
  vi.clearAllMocks()
  localStorage.clear()
  role = ''
  routeApi({
    'GET /me': () => ({ id: 'u1', email: 'a@b.c', timezone: 'Africa/Addis_Ababa' }),
    'GET /profile': () => ({ role }),
    'PUT /profile': (b) => ({ role: (b as { role: string }).role }),
    'PUT /platforms/:p/settings': (b) => b,
    'GET /threads': () => ({ items: [] }),
  })
})

function Where() {
  const l = useLocation()
  return (
    <p>
      at {l.pathname} {JSON.stringify(l.state)}
    </p>
  )
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<NewChatPage />} />
          <Route path="/welcome" element={<WelcomePage />} />
          <Route path="/import" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('a new account (no role yet) is not sent to a setup: it writes first (§4.5, 21 Nov 2026)', async () => {
  renderAt('/')
  expect(await screen.findByText('Every day has a story.')).toBeTruthy()
  expect(screen.queryByText('Where do you post?')).toBeNull()
})

test('the setup still opens when asked for at /welcome', async () => {
  role = 'Backend developer'
  renderAt('/welcome')
  expect(await screen.findByText('Where do you post?')).toBeTruthy()
})

test('an account that already has chats never sees the welcome', async () => {
  routeApi({
    'GET /me': () => ({ id: 'u1', email: 'a@b.c', timezone: 'UTC' }),
    'GET /profile': () => ({ role: '' }),
    'GET /threads': () => ({ items: [{ id: 't1', title: 'Old chat' }] }),
  })
  renderAt('/')
  expect(await screen.findByText('Every day has a story.')).toBeTruthy()
  expect(screen.queryByText('Where do you post?')).toBeNull()
})

test('who reads you: no chips means Skip and nothing is sent', async () => {
  renderAt('/welcome')
  await userEvent.click(await screen.findByRole('button', { name: 'X' }))
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
  await userEvent.type(screen.getByLabelText('What you do'), 'Dev')
  await userEvent.click(screen.getByRole('button', { name: 'Continue' }))
  expect(await screen.findByText('Who reads you?')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
  expect(await screen.findByText('Teach it your voice')).toBeTruthy()
  // An empty focus isn't sent; the profession starts as "developer" (FR-17).
  expect(sent('PUT /profile')).toEqual([
    { role: 'Dev', discipline: 'developer', audience_kind: '', main_goal: '' },
    { audiences: [] },
  ])
})

test('platforms → about you → who reads you → import', async () => {
  renderAt('/welcome')
  const go = () => userEvent.click(screen.getByRole('button', { name: 'Continue' }))
  await userEvent.click(await screen.findByRole('button', { name: 'X' }))
  await userEvent.click(screen.getByRole('button', { name: 'Telegram' }))
  await go()
  await userEvent.type(screen.getByLabelText('What you do'), 'Backend developer')
  await userEvent.type(screen.getByLabelText(/working on/), 'FastAPI')
  await go()
  expect(sent('PUT /profile')).toEqual([
    {
      role: 'Backend developer',
      discipline: 'developer',
      audience_kind: '',
      main_goal: '',
      focus: 'FastAPI',
    },
  ])
  expect(await screen.findByText('Who reads you?')).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: 'Developers' }))
  await userEvent.type(screen.getByLabelText('Other readers'), 'nurses{Enter}')
  expect(screen.getByRole('button', { name: 'Remove nurses' })).toBeTruthy()
  await go()
  await screen.findByText('Teach it your voice')
  expect(sent('PUT /profile')[1]).toEqual({ audiences: ['developers', 'nurses'] })
  expect(sent('PUT /platforms/x/settings')).toEqual([])
  await userEvent.click(screen.getByRole('button', { name: 'Import my posts' }))
  expect(await screen.findByText(/at \/import/)).toBeTruthy()
  expect(localStorage.getItem('voxlace-welcomed:u1')).toBe('1')
})
