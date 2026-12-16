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
    // The page asks once per platform (F4): X and Telegram get a draft, LinkedIn is busy.
    'POST /guest/drafts': (body) => {
      calls.push({ path: 'drafts', body })
      const [platform] = (body as { platforms: string[] }).platforms
      if (platform === 'linkedin')
        return {
          drafts: [],
          failures: [{ platform, code: 'ai_unavailable', message: 'The AI is busy.' }],
        }
      return {
        drafts: [
          draft(platform, platform === 'x' ? 'Shipped the fix.' : 'Fixed it.', `r-${platform}`),
        ],
        failures: [],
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
  // One request per platform, sent together.
  expect(calls.map((c) => c.body)).toEqual([
    { topic: 'Fixed sign-up', platforms: ['x'] },
    { topic: 'Fixed sign-up', platforms: ['linkedin'] },
    { topic: 'Fixed sign-up', platforms: ['telegram'] },
  ])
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
  expect(calls.at(-1)?.body).toEqual({ receipt: 'r-x', instruction: 'Shorter' })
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
  expect(calls.map((c) => c.body)).toEqual(
    ['x', 'linkedin', 'telegram'].map((p) => ({ starter: 'quote', platforms: [p] })),
  )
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
  expect(calls.at(-1)?.body).toEqual({ topic: 'Fixed sign-up', platforms: ['linkedin'] })
  expect(calls).toHaveLength(4)
  expect(screen.queryByRole('alert')).toBeNull()
})

test('when the AI is busy for every platform, Try again sends the same request', async () => {
  let busy = true
  routeApi({
    'POST /guest/drafts': (body) => {
      calls.push({ path: 'drafts', body })
      if (busy) throw new ApiError(503, 'ai_unavailable', 'The AI is busy right now.')
      const [platform] = (body as { platforms: string[] }).platforms
      return { drafts: [draft(platform, 'Shipped the fix.', `r-${platform}`)], failures: [] }
    },
  })
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  // Every platform failed: one error for the whole write, not three.
  expect(await screen.findByRole('alert')).toHaveTextContent('The AI is busy right now.')
  expect(screen.getAllByRole('alert')).toHaveLength(1)
  busy = false
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  expect(await screen.findByRole('article', { name: 'X draft' })).toBeInTheDocument()
  expect(calls.slice(3).map((c) => c.body)).toEqual(calls.slice(0, 3).map((c) => c.body))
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

test('each draft shows as soon as it lands, in the order the platforms were picked (F4)', async () => {
  const answer: Record<string, (v: unknown) => void> = {}
  routeApi({
    'POST /guest/drafts': (body) =>
      new Promise((resolve) => {
        answer[(body as { platforms: string[] }).platforms[0]] = resolve
      }),
  })
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  await vi.waitFor(() => expect(Object.keys(answer)).toHaveLength(3))
  // Telegram lands first: its card shows while X and LinkedIn are still writing.
  answer.telegram({ drafts: [draft('telegram', 'Fixed it.', 'r-t')], failures: [] })
  expect(await screen.findByRole('article', { name: 'Telegram draft' })).toBeInTheDocument()
  expect(screen.getByTestId('writing-x')).toBeInTheDocument()
  expect(screen.queryByTestId('writing-telegram')).toBeNull()
  expect(screen.getByText('Writing your X and LinkedIn drafts…')).toBeInTheDocument()
  // X lands next and goes first, as picked.
  answer.x({ drafts: [draft('x', 'Shipped the fix.', 'r-x')], failures: [] })
  await screen.findByRole('article', { name: 'X draft' })
  expect(screen.getAllByRole('article').map((a) => a.getAttribute('aria-label'))).toEqual([
    'X draft',
    'Telegram draft',
  ])
  answer.linkedin({ drafts: [draft('linkedin', 'Fixed sign-up.', 'r-l')], failures: [] })
  await screen.findByRole('article', { name: 'LinkedIn draft' })
  expect(screen.queryByTestId(/^writing-/)).toBeNull()
  expect(
    JSON.parse(localStorage.getItem('voxlace-guest')!).drafts.map(
      (d: { receipt: string }) => d.receipt,
    ),
  ).toEqual(['r-x', 'r-l', 'r-t'])
})

test('a change made while another draft is still writing is kept when that draft lands', async () => {
  const answer: Record<string, (v: unknown) => void> = {}
  routeApi({
    'POST /guest/drafts': (body) =>
      new Promise((resolve) => {
        answer[(body as { platforms: string[] }).platforms[0]] = resolve
      }),
    'POST /guest/revise': () => ({ draft: draft('x', 'Shipped.', 'r-x2'), question: null }),
  })
  renderGuest()
  await userEvent.type(screen.getByLabelText('What did you do today?'), 'Fixed sign-up')
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  await vi.waitFor(() => expect(Object.keys(answer)).toHaveLength(3))
  answer.x({ drafts: [draft('x', 'Shipped the fix.', 'r-x')], failures: [] })
  const card = await screen.findByRole('article', { name: 'X draft' })
  await userEvent.click(within(card).getByRole('button', { name: 'Shorter' }))
  await within(card).findByText('Shipped.')
  answer.telegram({ drafts: [draft('telegram', 'Fixed it.', 'r-t')], failures: [] })
  await screen.findByRole('article', { name: 'Telegram draft' })
  expect(
    within(screen.getByRole('article', { name: 'X draft' })).getByText('Shipped.'),
  ).toBeInTheDocument()
  expect(JSON.parse(localStorage.getItem('voxlace-guest')!).drafts[0].receipt).toBe('r-x2')
  // The change still counts: writing again asks first.
  answer.linkedin({ drafts: [draft('linkedin', 'Fixed sign-up.', 'r-l')], failures: [] })
  await screen.findByRole('article', { name: 'LinkedIn draft' })
  await userEvent.click(screen.getByRole('button', { name: 'Write 3 drafts' }))
  expect(await screen.findByRole('dialog', { name: 'Replace your drafts?' })).toBeInTheDocument()
})
