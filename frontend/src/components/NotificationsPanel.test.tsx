import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, vi } from 'vitest'
import type { DraftRow } from '../api/types'
import { row } from '../test/drafts'
import { calls, routeApi, sent } from '../test/fakeApi'
import { NotificationsPanel } from './NotificationsPanel'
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

test('a bot failure is red, says why under Details, and Retry has the bot post it once', async () => {
  botCanPost = true
  missed = [
    row({ id: 'f', status: 'approved', scheduled_for: ago(3), bot_error: 'The bot was removed' }),
  ]
  renderPanel()
  const card = (await group(/Needs attention/)).getByRole('listitem')
  expect(card).toHaveTextContent("Couldn't post")
  await userEvent.click(within(card).getByText('Details'))
  expect(within(card).getByText(/The bot was removed/)).toBeVisible()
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
  await userEvent.click(within(card).getByRole('button', { name: 'Unschedule' }))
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
