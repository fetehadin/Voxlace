import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { beforeEach, vi } from 'vitest'
import { ApiError } from '../../api/client'
import { routeApi } from '../../test/fakeApi'
import { GuestPage } from './GuestPage'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

const draft = (platform: string, text: string, receipt: string) => ({
  platform,
  text,
  length: { count: text.length, limit: 280, over: false },
  receipt,
})
let calls: { path: string; body: unknown }[] = []

beforeEach(() => {
  localStorage.clear()
  calls = []
  routeApi({
    'POST /guest/drafts': (body) => {
      calls.push({ path: 'drafts', body })
      return {
        drafts: [draft('x', 'Shipped the fix.', 'r-x')],
        failures: [{ platform: 'linkedin', code: 'ai_unavailable', message: 'The AI is busy.' }],
      }
    },
    'POST /guest/revise': (body) => {
      calls.push({ path: 'revise', body })
      return { draft: draft('x', 'Shipped.', 'r-x2'), question: null }
    },
  })
})

const renderGuest = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <GuestPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )

test('a guest writes drafts, sees a failed platform, and the drafts stay in this browser', async () => {
  renderGuest()
  expect(screen.getByText(/nothing saved on our server/)).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  const card = await screen.findByRole('article', { name: 'X draft' })
  expect(within(card).getByText('Shipped the fix.')).toBeInTheDocument()
  expect(within(card).getByText('AI draft')).toBeInTheDocument()
  expect(screen.getByRole('alert')).toHaveTextContent('LinkedIn: The AI is busy.')
  expect(calls[0].body).toEqual({
    topic: 'Fixed sign-up',
    platforms: ['x', 'linkedin', 'telegram'],
  })
  // A new account starts with the apps they tried (7 Dec 2026).
  expect(JSON.parse(localStorage.getItem('voxlace-platforms')!)).toEqual([
    'x',
    'linkedin',
    'telegram',
  ])
  expect(within(card).getByText('General style')).toBeInTheDocument()
  const kept = JSON.parse(localStorage.getItem('voxlace-guest')!)
  expect(kept.topic).toBe('Fixed sign-up')
  expect(kept.drafts[0].receipt).toBe('r-x')
})

test('a guest can ask for a change; Approve says what it does, then asks for an account', async () => {
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  const card = await screen.findByRole('article', { name: 'X draft' })
  await userEvent.click(within(card).getByRole('button', { name: 'Shorter' }))
  expect(await within(card).findByText('Shipped.')).toBeInTheDocument()
  expect(calls[1].body).toEqual({ receipt: 'r-x', instruction: 'Shorter' })
  expect(JSON.parse(localStorage.getItem('voxlace-guest')!).drafts[0].receipt).toBe('r-x2')
  expect(within(card).queryByRole('button', { name: /Send now/ })).not.toBeInTheDocument()
  await userEvent.click(within(card).getByRole('button', { name: 'Approve' }))
  expect(within(card).getByText(/Opens X with your post in the box/)).toBeInTheDocument()
  expect(
    within(card).getByRole('link', { name: 'Create a free account to approve' }),
  ).toHaveAttribute('href', '/login')
})

test('the platform picker needs at least one platform', async () => {
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Hi')
  const group = screen.getByRole('group', { name: 'Write for' })
  await userEvent.click(within(group).getByRole('button', { name: 'X' }))
  await userEvent.click(within(group).getByRole('button', { name: 'LinkedIn' }))
  await userEvent.click(within(group).getByRole('button', { name: 'Telegram' }))
  const send = screen.getByRole('button', { name: 'Write a draft' })
  expect(send).toHaveAttribute('aria-disabled', 'true')
  await userEvent.click(send)
  expect(calls).toHaveLength(0)
})

test('/try is just the box: a heading, Log in and Create an account, no homepage (FR-47)', () => {
  renderGuest()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('What did you do today?')
  expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute('href', '/login')
  expect(screen.getByRole('link', { name: 'Voxlace home' })).toHaveAttribute('href', '/')
  expect(screen.queryByRole('heading', { name: 'Questions' })).not.toBeInTheDocument()
  // No Privacy · Terms line at its foot (owner, 7 Dec 2026): only the credit.
  expect(screen.queryByRole('link', { name: 'Privacy' })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Terms' })).not.toBeInTheDocument()
})

test('one row of ideas, no roles and no example card; a starter fills the box (11 Dec 2026)', async () => {
  renderGuest()
  expect(screen.queryByRole('article', { name: 'Example draft' })).not.toBeInTheDocument()
  expect(screen.queryByRole('group', { name: 'I am a' })).not.toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Quote: write an idea post' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Something I finished today' }))
  const box = screen.getByLabelText('What did you do today?')
  expect(box).toHaveValue('Something I finished today: ')
  expect(box).toHaveFocus()
})

test('Stop keeps the text and drops a late answer (DESIGN §7)', async () => {
  let finish: (v: unknown) => void = () => {}
  routeApi({
    'POST /guest/drafts': () =>
      new Promise((resolve) => {
        finish = resolve
      }),
  })
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  expect(await screen.findByTestId('writing-x')).toBeInTheDocument()
  await userEvent.click(screen.getAllByRole('button', { name: 'Stop' })[0])
  expect(screen.queryByTestId('writing-x')).not.toBeInTheDocument()
  finish({ drafts: [draft('x', 'Too late.', 'r-late')], failures: [] })
  await new Promise((r) => setTimeout(r, 0))
  expect(screen.queryByText('Too late.')).not.toBeInTheDocument()
  expect(screen.getByLabelText('What did you do today?')).toHaveValue('Fixed sign-up')
})

test('the guest daily limit is a quiet note with sign-up, not an error', async () => {
  routeApi({
    'POST /guest/drafts': () => {
      throw new ApiError(429, 'guest_limit', "You've used today's free guest drafts.")
    },
  })
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  expect(await screen.findByText(/Come back tomorrow/)).toBeInTheDocument()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull() // it would only fail
  expect(screen.getByRole('link', { name: 'create a free account' })).toHaveAttribute(
    'href',
    '/login',
  )
})

test('a guest gets a life quote in one tap (FR-61)', async () => {
  renderGuest()
  await userEvent.click(screen.getByRole('button', { name: 'Quote: write an idea post' }))
  expect(await screen.findByRole('article', { name: 'X draft' })).toBeInTheDocument()
  expect(calls[0].body).toEqual({ starter: 'quote', platforms: ['x', 'linkedin', 'telegram'] })
})

test('text deleted after writing stays deleted after a refresh (beta feedback)', async () => {
  const first = renderGuest()
  const box = screen.getByLabelText('What did you do today?')
  await userEvent.type(box, 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  await screen.findByRole('article', { name: 'X draft' })
  await userEvent.clear(box)
  first.unmount()
  renderGuest()
  expect(screen.getByLabelText('What did you do today?')).toHaveValue('')
  // The drafts are still there.
  expect(await screen.findByRole('article', { name: 'X draft' })).toBeInTheDocument()
})

test('Try again writes only the platform that failed and keeps the draft already there', async () => {
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  await screen.findByRole('article', { name: 'X draft' })
  routeApi({
    'POST /guest/drafts': (body) => {
      calls.push({ path: 'drafts', body })
      return { drafts: [draft('linkedin', 'Fixed sign-up for everyone.', 'r-l')], failures: [] }
    },
  })
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('article', { name: 'LinkedIn draft' })).toBeInTheDocument()
  expect(screen.getByRole('article', { name: 'X draft' })).toBeInTheDocument()
  expect(calls[1].body).toEqual({ topic: 'Fixed sign-up', platforms: ['linkedin'] })
  expect(screen.queryByRole('alert')).toBeNull()
})

test('when the AI is busy for every platform, Try again sends the same request', async () => {
  let busy = true
  routeApi({
    'POST /guest/drafts': (body) => {
      calls.push({ path: 'drafts', body })
      if (busy) throw new ApiError(503, 'ai_unavailable', 'The AI is busy right now.')
      return { drafts: [draft('x', 'Shipped the fix.', 'r-x')], failures: [] }
    },
  })
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('The AI is busy right now.')
  busy = false
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('article', { name: 'X draft' })).toBeInTheDocument()
  expect(calls[1].body).toEqual(calls[0].body)
})

test('writing again after a change asks first, and keeping the drafts sends nothing (F6)', async () => {
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  const card = await screen.findByRole('article', { name: 'X draft' })
  await userEvent.click(within(card).getByRole('button', { name: 'Shorter' }))
  await within(card).findByText('Shipped.')
  const before = calls.length
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  const dialog = await screen.findByRole('dialog', { name: 'Replace your drafts?' })
  await userEvent.click(within(dialog).getByRole('button', { name: 'Keep my drafts' }))
  expect(calls.length).toBe(before)
  expect(within(card).getByText('Shipped.')).toBeInTheDocument()
})

test('while writing, a guest gets one status line and no Stop on each card (F2, F5)', async () => {
  routeApi({ 'POST /guest/drafts': () => new Promise(() => {}) })
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  expect(
    await screen.findByText('Writing your X, LinkedIn and Telegram drafts…'),
  ).toBeInTheDocument()
  expect(screen.getAllByTestId(/^writing-/)).toHaveLength(3)
  for (const card of screen.getAllByTestId(/^writing-/))
    expect(within(card).queryByRole('button', { name: /stop/i })).toBeNull()
  expect(screen.queryByText(/You can leave this page/)).toBeNull()
})
