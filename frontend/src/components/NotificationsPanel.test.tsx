import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, vi } from 'vitest'
import type { DraftRow } from '../api/types'
import { row } from '../test/drafts'
import { calls, routeApi, sent } from '../test/fakeApi'
import { NotificationsPanel } from './NotificationsPanel'
import { resetReadNotices } from '../lib/seenNotices'
import { Sheet, SheetContent, SheetDescription, SheetTitle } from './ui/sheet'

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()

let due: DraftRow[] = []
let missed: DraftRow[] = []
let approved: DraftRow[] = []
let posted: DraftRow[] = []
let botCanPost = false
let reminder = false

beforeEach(() => {
  resetReadNotices()
  due = []
  missed = []
  approved = []
  posted = []
  botCanPost = false
  reminder = false
  routeApi({
    'GET /me': () => ({ id: 'u1', timezone: 'UTC' }),
    'GET /me/notifications': () => ({ due, missed, checkin_reminder: reminder }),
    'GET /drafts': (_b, _i, path) => ({
      items: path?.includes('status=published') ? posted : approved,
    }),
    'GET /platforms/telegram': () => ({ channel: '@mine' }),
    'GET /telegram': () => ({
      channel: botCanPost ? { title: 'My channel', can_post: true } : null,
    }),
    'POST /drafts/:id/publish': () => row({ status: 'published' }),
    'PATCH /drafts/:id': (body) => ({ ...row(), ...(body as object) }),
  })
})

const renderPanel = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Sheet open>
          <SheetContent>
            <SheetTitle>Notifications</SheetTitle>
            <SheetDescription>test</SheetDescription>
            <NotificationsPanel />
          </SheetContent>
        </Sheet>
      </MemoryRouter>
    </QueryClientProvider>,
  )

const group = async (name: RegExp) =>
  within((await screen.findByRole('heading', { name })).closest('section')!)

test('groups: needs attention with real lateness, upcoming and completed (last day only)', async () => {
  missed = [row({ id: 'm', platform: 'x', status: 'approved', scheduled_for: ago(125) })]
  due = [row({ id: 'd', platform: 'linkedin', status: 'approved', scheduled_for: ago(5) })]
  approved = [row({ id: 'u', status: 'approved', scheduled_for: ago(-600), text: 'Later post' })]
  posted = [
    row({ id: 'p', status: 'published', published_at: ago(30), text: 'Went out today' }),
    row({ id: 'old', status: 'published', published_at: ago(60 * 48), text: 'Two days ago' }),
  ]
  renderPanel()
  const attention = await group(/Needs attention/)
  const cards = attention.getAllByRole('listitem')
  expect(cards[0]).toHaveTextContent('Missed')
  expect(cards[0]).toHaveTextContent('2 h 5 min late')
  expect(cards[1]).toHaveTextContent('Due now')
  expect(cards[1]).toHaveTextContent('5 min late')
  expect((await group(/Upcoming/)).getByText('Later post')).toBeInTheDocument()
  const done = await group(/Completed/)
  expect(done.getByText('Went out today')).toBeInTheDocument()
  expect(done.queryByText('Two days ago')).not.toBeInTheDocument()
})

test('a bot failure is red, says why, and Retry has the bot post it once', async () => {
  botCanPost = true
  missed = [
    row({ id: 'f', status: 'approved', scheduled_for: ago(3), bot_error: 'The bot was removed' }),
  ]
  renderPanel()
  const card = (await group(/Needs attention/)).getByRole('listitem')
  expect(card).toHaveTextContent("Couldn't post")
  expect(card).toHaveTextContent("The bot couldn't post it: The bot was removed")
  const retry = await within(card).findByRole('button', { name: 'Retry' })
  await userEvent.click(retry)
  expect(calls().filter((c) => c === 'POST /drafts/f/publish')).toHaveLength(1)
})

test('Send now on a missed X post hands it off and asks "Did you post it?"', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  Object.assign(navigator, { clipboard: { writeText: vi.fn().mockResolvedValue(undefined) } })
  missed = [row({ id: 'm', platform: 'x', status: 'approved', scheduled_for: ago(90) })]
  renderPanel()
  const card = (await group(/Needs attention/)).getByRole('listitem')
  await userEvent.click(within(card).getByRole('button', { name: 'Send now' }))
  expect(open).toHaveBeenCalledWith(
    expect.stringContaining('x.com/intent/tweet'),
    '_blank',
    expect.anything(),
  )
  expect(await within(card).findByText('Did you post it?')).toBeInTheDocument()
  open.mockRestore()
})

test('Unschedule asks first, then removes the time and keeps it approved', async () => {
  approved = [row({ id: 'u', status: 'approved', scheduled_for: ago(-600) })]
  renderPanel()
  const card = (await group(/Upcoming/)).getByRole('listitem')
  await userEvent.click(within(card).getByRole('button', { name: /More for this/ }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Unschedule' }))
  const dialog = await screen.findByRole('dialog', { name: 'Take this post off the calendar?' })
  expect(sent('PATCH /drafts/u')).toEqual([])
  await userEvent.click(within(dialog).getByRole('button', { name: 'Unschedule' }))
  expect(sent('PATCH /drafts/u')).toEqual([{ scheduled_for: null }])
  expect(await screen.findByText('Telegram post taken off the calendar.')).toBeInTheDocument()
})

test('the check-in reminder sits under Today with a link to write it', async () => {
  reminder = true
  renderPanel()
  const today = await group(/Today/)
  expect(today.getByRole('link', { name: 'Write it' })).toHaveAttribute('href', '/')
})

test('with nothing at all, it says you are caught up', async () => {
  renderPanel()
  expect(await screen.findByText("You're all caught up")).toBeInTheDocument()
})

test('All and Unread: acting on a card or Mark all as read moves it out of Unread', async () => {
  missed = [row({ id: 'm', platform: 'x', status: 'approved', scheduled_for: ago(90) })]
  approved = [row({ id: 'u', status: 'approved', scheduled_for: ago(-600) })]
  renderPanel()
  expect(await screen.findByRole('button', { name: 'All (2)' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(screen.getByRole('button', { name: 'Unread (2)' })).toBeInTheDocument()
  // The ⋯ menu marks one read.
  const upcoming = (await group(/Upcoming/)).getByRole('listitem')
  expect(upcoming).toHaveTextContent('Unread.')
  await userEvent.click(within(upcoming).getByRole('button', { name: /More for this/ }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Mark as read' }))
  expect(screen.getByRole('button', { name: 'Unread (1)' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Unread (1)' }))
  expect(screen.queryByRole('heading', { name: /Upcoming/ })).not.toBeInTheDocument()
  expect(screen.getByRole('heading', { name: /Needs attention/ })).toBeInTheDocument()
  // Mark all as read empties Unread but hides nothing from All.
  await userEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))
  expect(screen.getByText('Nothing unread')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'All (2)' }))
  expect(screen.getByRole('heading', { name: /Needs attention/ })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: /Upcoming/ })).toBeInTheDocument()
})

test('Notification settings opens the reminders in Profile', async () => {
  renderPanel()
  expect(await screen.findByRole('link', { name: 'Notification settings' })).toHaveAttribute(
    'href',
    '/profile?tab=audience&section=reminders',
  )
})
