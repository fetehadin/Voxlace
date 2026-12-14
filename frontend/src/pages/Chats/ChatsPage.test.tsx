import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, vi } from 'vitest'
import type { ThreadRow } from '../../api/types'
import { routeApi, sent } from '../../test/fakeApi'
import { ChatsPage } from './ChatsPage'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

const chat = (id: string, title: string, extra: Partial<ThreadRow> = {}): ThreadRow => ({
  id,
  title,
  platforms: ['x', 'linkedin'],
  updated_at: '2026-11-29T12:00:00Z',
  pinned: false,
  archived: false,
  ...extra,
})

let items: ThreadRow[] = []

beforeEach(() => {
  items = [
    chat('t1', 'Shipped the Telegram bot', { pinned: true }),
    chat('t2', 'Importer week'),
    chat('t3', 'Old bot idea', { archived: true }),
  ]
  routeApi({
    'GET /threads': () => ({ items }),
    'GET /me': () => ({ timezone: 'UTC' }),
    'PATCH /threads/:id': (body) => ({ ...items[2], ...(body as object) }),
  })
})

const renderPage = (path = '/chats') =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/chats" element={<ChatsPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

test('lists chats that are not archived, with their platforms', async () => {
  renderPage()
  const link = await screen.findByRole('link', { name: /Shipped the Telegram bot/ })
  expect(link).toHaveAttribute('href', '/chat/t1')
  expect(within(link).getByText('X, LinkedIn')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Importer week/ })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Old bot idea/ })).not.toBeInTheDocument()
})

test('search matches every typed word, in any order', async () => {
  renderPage()
  await screen.findByRole('link', { name: /Importer week/ })
  await userEvent.type(screen.getByRole('searchbox', { name: 'Search chats' }), 'bot telegram')
  expect(screen.getByRole('link', { name: /Shipped the Telegram bot/ })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Importer week/ })).not.toBeInTheDocument()
  await userEvent.type(screen.getByRole('searchbox'), ' nothing')
  expect(screen.getByText(/No chats match/)).toBeInTheDocument()
})

test('the Archived tab shows archived chats and can unarchive one', async () => {
  renderPage('/chats?view=archived')
  expect(await screen.findByRole('link', { name: /Old bot idea/ })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: /Importer week/ })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'More for Old bot idea' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Unarchive' }))
  expect(sent('PATCH /threads/t3')).toContainEqual({ archived: false })
})

test('All and Archived are toggle buttons that switch the list, not tabs without panels', async () => {
  renderPage()
  await screen.findByRole('link', { name: /Importer week/ })
  expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  const filters = screen.getByRole('group', { name: 'Which chats' })
  const all = within(filters).getByRole('button', { name: 'All' })
  const archived = within(filters).getByRole('button', { name: /^Archived/ })
  expect(all).toHaveAttribute('aria-pressed', 'true')
  expect(archived).toHaveAttribute('aria-pressed', 'false')
  await userEvent.click(archived)
  expect(await screen.findByRole('link', { name: /Old bot idea/ })).toBeInTheDocument()
  expect(archived).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByRole('link', { name: /Importer week/ })).not.toBeInTheDocument()
})

test('with no chats at all, it offers to start one', async () => {
  items = []
  renderPage()
  expect(await screen.findByText('Your chats will appear here.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Start a chat' })).toHaveAttribute('href', '/')
})
