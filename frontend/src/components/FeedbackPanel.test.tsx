import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, vi } from 'vitest'
import { calls, routeApi, sent } from '../test/fakeApi'
import { BehindProfile } from '../lib/profileWindow'
import { FeedbackPanel } from './FeedbackPanel'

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
      {/* Profile opens over the page you were on: Calendar here. */}
      <MemoryRouter initialEntries={['/profile?tab=feedback']}>
        <BehindProfile.Provider value="/calendar">
          <FeedbackPanel />
        </BehindProfile.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  )

test('a waiting reply shows in Profile → Feedback and is marked seen (FR-64)', async () => {
  renderIt()
  expect(await screen.findByText('Fixed it, thank you!')).toBeVisible()
  expect(screen.getByText(/Done/)).toBeVisible()
  await vi.waitFor(() => expect(calls()).toContain('POST /feedback/seen'))
})

test('sends the kind, the message and the page behind Profile; Send another clears it', async () => {
  const user = userEvent.setup()
  renderIt()
  await user.click(await screen.findByRole('button', { name: 'Idea' }))
  const send = screen.getByRole('button', { name: 'Send feedback' })
  expect(send).toBeDisabled()
  await user.type(screen.getByLabelText('Your message'), 'Keep my line breaks please')
  await user.click(send)
  expect(sent('POST /feedback')).toEqual([
    { kind: 'idea', message: 'Keep my line breaks please', page: '/calendar' },
  ])
  expect(await screen.findByText("Sent. Thank you, it's with the team.")).toBeVisible()
  await user.click(screen.getByRole('button', { name: 'Send another' }))
  expect(screen.getByLabelText('Your message')).toHaveValue('')
})
