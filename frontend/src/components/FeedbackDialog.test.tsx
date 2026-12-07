import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, vi } from 'vitest'
import { calls, routeApi, sent } from '../test/fakeApi'
import { FeedbackDialog } from './FeedbackDialog'

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

let unseen = 1
beforeEach(() => {
  unseen = 1
  routeApi({
    'GET /me': () => ({ id: 'u', email: 'a@b.c', admitted: true, privacy_accepted: true }),
    'GET /feedback': () => ({
      unseen_replies: unseen,
      items: [
        {
          id: 'f1',
          kind: 'bug',
          message: 'The calendar button does nothing',
          page: '/calendar',
          status: 'resolved',
          reply: 'Fixed it, thank you!',
          replied_at: '2026-12-06T10:00:00Z',
          reply_seen_at: null,
          created_at: '2026-12-05T10:00:00Z',
        },
      ],
    }),
    'POST /feedback/seen': () => {
      unseen = 0
      return null
    },
    'POST /feedback': () => ({}),
  })
})

const renderIt = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/calendar']}>
        <FeedbackDialog />
      </MemoryRouter>
    </QueryClientProvider>,
  )

test('a waiting reply is announced, shown when opened, then marked seen (FR-64)', async () => {
  const user = userEvent.setup()
  renderIt()
  const open = await screen.findByRole('button', { name: /Send feedback, 1 new replies/ })
  await user.click(open)
  expect(screen.getByText('Fixed it, thank you!')).toBeVisible()
  expect(screen.getByText(/Done/)).toBeVisible()
  await vi.waitFor(() => expect(calls()).toContain('POST /feedback/seen'))
})

test('sends the kind, the message and the page it came from', async () => {
  const user = userEvent.setup()
  renderIt()
  await user.click(await screen.findByRole('button', { name: /Send feedback/ }))
  await user.click(screen.getByRole('button', { name: 'Idea' }))
  const send = screen.getByRole('button', { name: 'Send' })
  expect(send).toBeDisabled()
  await user.type(screen.getByLabelText('Your message'), 'Keep my line breaks please')
  await user.click(send)
  expect(sent('POST /feedback')).toEqual([
    { kind: 'idea', message: 'Keep my line breaks please', page: '/calendar' },
  ])
  expect(await screen.findByText("Sent. Thank you, it's with the team.")).toBeVisible()
})
