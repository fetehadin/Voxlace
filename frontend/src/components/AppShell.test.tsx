import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, vi } from 'vitest'
import type { DraftRow } from '../api/types'
import { row } from '../test/drafts'
import { routeApi } from '../test/fakeApi'
import { api } from '../api/client'
import { AppShell } from './AppShell'
import { resetReadNotices } from '../lib/seenNotices'

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

beforeEach(() => {
  localStorage.clear()
  resetReadNotices()
  delete document.documentElement.dataset.theme
  due = []
  missed = []
  routeApi({
    'GET /me': () => ({
      id: 'u1',
      email: 'fetehadin@example.com',
      admitted: true,
      privacy_accepted: true,
    }),
    'GET /me/notifications': () => ({ due, missed, checkin_reminder: false }),
    'GET /threads': () => ({
      items: [
        {
          id: 't1',
          title: 'Finished the importer',
          platforms: ['x'],
          updated_at: '',
          pinned: false,
          archived: false,
        },
      ],
    }),
    'GET /platforms/telegram': () => ({ channel: null }),
    'GET /telegram': () => ({ channel: null }),
    'GET /drafts': () => ({ items: [] }),
    'GET /feedback': () => ({ items: [], unseen_replies: 0 }),
  })
})

let due: DraftRow[] = []
let missed: DraftRow[] = []

const renderShell = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AppShell />
      </MemoryRouter>
    </QueryClientProvider>,
  )

const sidebar = () => screen.getAllByRole('navigation', { name: 'Main' })[0].closest('aside')!

test('the sidebar has New chat, Chats, past chats, Drafts by platform, Calendar and Profile (§2)', async () => {
  renderShell()
  const side = within(sidebar())
  expect(side.getByRole('link', { name: 'New chat' })).toHaveAttribute('href', '/')
  expect(await side.findByRole('link', { name: 'Finished the importer' })).toHaveAttribute(
    'href',
    '/chat/t1',
  )
  for (const [name, href] of [
    ['All chats', '/chats'],
    ['X drafts', '/drafts/x'],
    ['LinkedIn drafts', '/drafts/linkedin'],
    ['Telegram drafts', '/drafts/telegram'],
    ['Calendar', '/calendar'],
  ])
    expect(side.getByRole('link', { name })).toHaveAttribute('href', href)
  expect(await side.findByText('fetehadin')).toBeInTheDocument()
  expect(side.getByRole('link', { name: /Profile & settings/ })).toHaveAttribute('href', '/profile')
})

test('Drafts folds its platforms away and remembers it', async () => {
  const { unmount } = renderShell()
  const toggle = within(sidebar()).getByRole('button', { name: 'Drafts' })
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await userEvent.click(toggle)
  expect(within(sidebar()).queryByRole('link', { name: 'LinkedIn drafts' })).not.toBeInTheDocument()
  unmount()
  renderShell()
  expect(within(sidebar()).getByRole('button', { name: 'Drafts' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
})

test('the theme icon in the header switches light ⇄ dark (no mixed theme in v3)', async () => {
  renderShell()
  const seen = []
  for (let i = 0; i < 3; i++) {
    await userEvent.click(within(sidebar()).getByRole('button', { name: /^Theme:/ }))
    seen.push(document.documentElement.dataset.theme)
  }
  expect(seen).toEqual(['dark', 'light', 'dark'])
})

test('the fold button sits outside the floating sidebar, keeps labels and is remembered', async () => {
  const { unmount } = renderShell()
  // Outside the card, at the top of the page (owner, 10 Dec 2026).
  expect(within(sidebar()).queryByRole('button', { name: 'Collapse sidebar' })).toBeNull()
  await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
  expect(within(sidebar()).getByRole('link', { name: 'New chat' })).toBeInTheDocument()
  expect(within(sidebar()).getByRole('link', { name: 'Chats' })).toBeInTheDocument()
  unmount()
  renderShell()
  expect(screen.getByRole('button', { name: 'Expand sidebar' })).toHaveAttribute(
    'aria-expanded',
    'false',
  )
})

test('when a post is due, the bell opens the notifications with Send now', async () => {
  due = [row({ status: 'approved', platform: 'linkedin', scheduled_for: '2026-10-22T08:00:00Z' })]
  missed = [row({ id: 'm1', status: 'approved', scheduled_for: '2026-10-20T08:00:00Z' })]
  renderShell()
  const bell = await within(sidebar()).findByRole('button', { name: '2 things need you' })
  await userEvent.click(bell)
  const panel = await screen.findByRole('dialog', { name: 'Notifications' })
  expect(within(panel).getByRole('heading', { name: /Needs attention/ })).toBeInTheDocument()
  expect(within(panel).getByText('Due now')).toBeInTheDocument()
  expect(within(panel).getByText('Missed')).toBeInTheDocument()
  expect(within(panel).getAllByRole('button', { name: 'Send now' })).toHaveLength(2)
  expect(within(panel).getAllByRole('button', { name: 'Change time' })).toHaveLength(2)
})

test('no bell when nothing is due', async () => {
  renderShell()
  await within(sidebar()).findByText('fetehadin')
  expect(within(sidebar()).queryByRole('button', { name: /need you/ })).not.toBeInTheDocument()
})

test('New chat is an action, so it never shows as the current page', async () => {
  renderShell()
  const link = within(sidebar()).getByRole('link', { name: 'New chat' })
  expect(link).toHaveAttribute('aria-current', 'page')
  expect(link.className).not.toMatch(/bg-sunken font-semibold/)
})

test('Chats is its own section with the recent chats, no refresh button', async () => {
  renderShell()
  const side = within(sidebar())
  expect(side.getByRole('heading', { name: 'Chats' })).toBeInTheDocument()
  expect(await side.findByRole('link', { name: 'Finished the importer' })).toBeInTheDocument()
  expect(side.queryByRole('button', { name: 'Refresh chats' })).toBeNull()
})

test('Search in the sidebar opens Go to anything', async () => {
  renderShell()
  await userEvent.click(within(sidebar()).getByRole('button', { name: 'Search' }))
  expect(await screen.findByRole('dialog')).toBeInTheDocument()
})

test('the sidebar edge resizes it with the keyboard, within its limits, remembered', () => {
  renderShell()
  const edge = screen.getByRole('separator', { name: 'Resize sidebar' })
  expect(edge).toHaveAttribute('aria-valuenow', '260')
  fireEvent.keyDown(edge, { key: 'ArrowRight' })
  expect(edge).toHaveAttribute('aria-valuenow', '276')
  fireEvent.keyDown(edge, { key: 'End' })
  expect(edge).toHaveAttribute('aria-valuenow', '420')
  fireEvent.keyDown(edge, { key: 'Home' })
  expect(edge).toHaveAttribute('aria-valuenow', '208')
  expect(localStorage.getItem('voxlace-sidebar-width')).toBe('208')
  fireEvent.doubleClick(edge)
  expect(edge).toHaveAttribute('aria-valuenow', '260')
})

test('dragging the edge sets the width; dragging far past the minimum collapses to the rail', () => {
  renderShell()
  const edge = screen.getByRole('separator', { name: 'Resize sidebar' })
  fireEvent.pointerDown(edge, { pointerId: 1, clientX: 260 })
  fireEvent.pointerMove(edge, { pointerId: 1, clientX: 330 })
  fireEvent.pointerUp(edge, { pointerId: 1, clientX: 330 })
  expect(edge).toHaveAttribute('aria-valuenow', '330')
  fireEvent.pointerDown(edge, { pointerId: 1, clientX: 330 })
  fireEvent.pointerUp(edge, { pointerId: 1, clientX: 80 })
  expect(screen.queryByRole('separator', { name: 'Resize sidebar' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Expand sidebar' })).toBeInTheDocument()
})

test('the bell counts unread only and stays while something needs you', async () => {
  missed = [row({ id: 'm1', status: 'approved', scheduled_for: '2026-10-20T08:00:00Z' })]
  renderShell()
  await userEvent.click(await within(sidebar()).findByRole('button', { name: '1 thing needs you' }))
  const panel = await screen.findByRole('dialog', { name: 'Notifications' })
  await userEvent.click(within(panel).getByRole('button', { name: 'Mark all as read' }))
  await userEvent.keyboard('{Escape}')
  // Read, but still missed: the bell stays, without a number.
  expect(
    await within(sidebar()).findByRole('button', { name: 'Notifications' }),
  ).toBeInTheDocument()
})

test("the phone's ☰ holds New chat first, drafts, calendar, chats and Profile; no tab bar", async () => {
  renderShell()
  await userEvent.click(screen.getByRole('button', { name: 'Menu' }))
  const menu = within(await screen.findByRole('dialog', { name: 'Menu' }))
  expect(menu.getByRole('link', { name: 'New chat' })).toHaveAttribute('href', '/')
  // New chat sits on top, above the drafts (owner, 11 Dec 2026).
  expect(menu.getAllByRole('link')[0]).toHaveAccessibleName('New chat')
  for (const [name, href] of [
    ['X drafts', '/drafts/x'],
    ['LinkedIn drafts', '/drafts/linkedin'],
    ['Telegram drafts', '/drafts/telegram'],
    ['Calendar', '/calendar'],
  ])
    expect(menu.getByRole('link', { name })).toHaveAttribute('href', href)
  expect(menu.getByRole('link', { name: /Profile & settings/ })).toHaveAttribute('href', '/profile')
  // The old bottom tab bar (Chat · Drafts · Calendar · Profile) is gone.
  expect(screen.queryByRole('link', { name: 'Chat' })).not.toBeInTheDocument()
  expect(menu.queryByRole('link', { name: 'Past check-ins' })).not.toBeInTheDocument()
  expect(menu.getByRole('button', { name: 'Dark mode' })).toBeInTheDocument()
  await userEvent.click(await menu.findByRole('link', { name: 'Finished the importer' }))
  expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument()
})

test('no Send feedback in the sidebar (it lives in Profile); Admin for admins; one visit per tab (FR-57)', async () => {
  sessionStorage.clear()
  vi.mocked(api).mockClear()
  const { unmount } = renderShell()
  await within(sidebar()).findByRole('link', { name: 'Finished the importer' })
  expect(within(sidebar()).queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()
  expect(within(sidebar()).queryByRole('button', { name: /Send feedback/ })).toBeNull()
  unmount()

  routeApi({
    'GET /me': () => ({
      id: 'u1',
      email: 'fetehadin@example.com',
      admitted: true,
      privacy_accepted: true,
      admin_role: 'super',
    }),
    'POST /me/visit': () => null,
    'GET /me/notifications': () => ({ due: [], missed: [], checkin_reminder: false }),
    'GET /threads': () => ({ items: [] }),
    'GET /telegram': () => ({ channel: null }),
    'GET /drafts': () => ({ items: [] }),
    'GET /feedback': () => ({ items: [], unseen_replies: 0 }),
  })
  renderShell()
  expect(await within(sidebar()).findByRole('link', { name: 'Admin' })).toHaveAttribute(
    'href',
    '/admin',
  )
  expect(within(sidebar()).queryByRole('button', { name: /Send feedback/ })).toBeNull()
  const visits = vi.mocked(api).mock.calls.filter((c) => String(c[0]) === '/me/visit')
  expect(visits).toHaveLength(1) // once per tab: the second render didn't count again
})

test('a reply from the team shows on the way into Profile and opens Feedback (FR-64)', async () => {
  routeApi({
    'GET /me': () => ({
      id: 'u1',
      email: 'nezira@example.com',
      admitted: true,
      privacy_accepted: true,
    }),
    'POST /me/visit': () => null,
    'GET /me/notifications': () => ({ due: [], missed: [], checkin_reminder: false }),
    'GET /threads': () => ({ items: [] }),
    'GET /telegram': () => ({ channel: null }),
    'GET /drafts': () => ({ items: [] }),
    'GET /feedback': () => ({ items: [], unseen_replies: 1 }),
  })
  renderShell()
  const link = await within(sidebar()).findByRole('link', { name: /New reply to your feedback/ })
  expect(link).toHaveAttribute('href', '/profile?tab=feedback')
})
