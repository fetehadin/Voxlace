import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterAll, beforeEach, vi } from 'vitest'
import { ApiError } from '../../api/client'
import type { DraftRow } from '../../api/types'
import { row } from '../../test/drafts'
import { routeApi, sent } from '../../test/fakeApi'
import { NewChatPage } from './NewChatPage'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

const realMatchMedia = window.matchMedia
/** A computer (768px and wider) or a phone: the page lays out differently (6 Dec 2026). */
function screenIs(kind: 'computer' | 'phone') {
  window.matchMedia = (query: string) => ({
    ...realMatchMedia(query),
    matches: kind === 'computer' && query.startsWith('(min-width'),
  })
}

afterAll(() => {
  window.matchMedia = realMatchMedia
})

let fail = false
let profession = ''
let drafts: DraftRow[] = []
let githubDays: Array<{ day: string; lines: string[] }> = []
beforeEach(() => {
  screenIs('computer')
  fail = false
  githubDays = []
  profession = ''
  drafts = []
  localStorage.clear()
  localStorage.setItem('voxlace-welcomed:u1', '1') // the first-run welcome has its own tests
  routeApi({
    'GET /me': () => ({ id: 'u1', email: 'a@b.c', timezone: 'UTC' }),
    'GET /profile': () => ({ role: 'x', discipline: profession }),
    'GET /threads': () => ({ items: [] }),
    'GET /drafts': () => ({ items: drafts }),
    'GET /github/recent': () => ({ days: githubDays }),
    'GET /ideas/starters': () => ({
      chips: ['Quote', 'Fact', 'Resource', 'Tip'].map((l) => ({ key: l.toLowerCase(), label: l })),
      options: [],
    }),
    'POST /ideas': () => ({ id: 't7' }),
    'POST /threads': () => {
      if (fail) throw new ApiError(429, 'rate_limited', 'The AI is busy right now.')
      return { id: 't9' }
    },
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

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<NewChatPage />} />
          <Route path="/chat/:id" element={<Where />} />
          <Route path="/profile" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

test('Enter saves the check-in and opens the chat writing the picked platforms', async () => {
  localStorage.setItem('voxlace-platforms', JSON.stringify(['telegram']))
  renderPage()
  const box = screen.getByLabelText('What happened today?')
  await userEvent.click(screen.getByRole('button', { name: 'X' }))
  await userEvent.type(box, 'Fixed the counter{Enter}')
  expect(await screen.findByText('at /chat/t9 {"write":["telegram","x"]}')).toBeInTheDocument()
  expect(sent('POST /threads')[0]).toMatchObject({ text: 'Fixed the counter' })
})

test('Shift+Enter is a new line; an empty box sends nothing', async () => {
  renderPage()
  const box = screen.getByLabelText('What happened today?')
  await userEvent.type(box, '{Enter}')
  expect(sent('POST /threads')).toEqual([])
  await userEvent.type(box, 'One{Shift>}{Enter}{/Shift}Two')
  expect(box).toHaveValue('One\nTwo')
})

test('Options has no "Save as a check-in"; "/" lists /save (11 Dec 2026)', async () => {
  renderPage()
  await userEvent.click(screen.getByRole('button', { name: 'Options' }))
  expect(await screen.findByRole('menu')).toBeInTheDocument()
  expect(screen.queryByRole('menuitem', { name: /Save as a check-in/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('menuitem', { name: /Past check-ins/ })).not.toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  await userEvent.type(screen.getByLabelText('What happened today?'), '/sa')
  expect(screen.getByRole('option', { name: /save/ })).toBeInTheDocument()
})

test('"/" lists commands: /linkedin writes for LinkedIn only', async () => {
  renderPage()
  const box = screen.getByLabelText('What happened today?')
  await userEvent.type(box, '/link')
  expect(screen.getByRole('option', { name: /linkedin/ })).toBeInTheDocument()
  await userEvent.keyboard('{Enter}')
  expect(box).toHaveValue('')
  expect(screen.getByRole('button', { name: 'LinkedIn' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('button', { name: 'Telegram' })).toHaveAttribute('aria-pressed', 'false')
})

test('starters follow the profession, so a teacher never sees developer ideas', async () => {
  profession = 'teacher'
  renderPage()
  expect(
    await screen.findByRole('button', { name: 'A lesson that worked today' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Today I shipped' })).not.toBeInTheDocument()
})

test('a failure keeps the text where it was (NFR-4)', async () => {
  fail = true
  renderPage()
  const box = screen.getByLabelText('What happened today?')
  await userEvent.type(box, 'Wrote the docs{Enter}')
  expect(await screen.findByRole('alert')).toHaveTextContent('The AI is busy right now.')
  expect(box).toHaveValue('Wrote the docs')
})

test('a new account goes straight to the box: no setup first (§4.5)', async () => {
  localStorage.clear()
  renderPage()
  expect(await screen.findByLabelText('What happened today?')).toBeInTheDocument()
  expect(
    await screen.findByText(
      /Write one line about your day. You get a draft for each app you pick. Nothing posts until you approve it./,
    ),
  ).toBeInTheDocument()
})

test('a new account starts with all three apps picked (7 Dec 2026)', () => {
  renderPage()
  expect(screen.getByRole('button', { name: 'Write 3 drafts' })).toBeInTheDocument()
})

test('the button says what Enter writes; with no app picked it saves a check-in', async () => {
  localStorage.setItem('voxlace-platforms', JSON.stringify(['telegram']))
  renderPage()
  // Telegram is the remembered choice here.
  expect(screen.getByRole('button', { name: 'Write a Telegram draft' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'X' }))
  expect(screen.getByRole('button', { name: 'Write 2 drafts' })).toBeInTheDocument()
  // The logos say who it's for: no "For Telegram and X · Shift+Enter…" line (3 Dec 2026).
  expect(screen.queryByText(/For Telegram and X/)).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'X' }))
  await userEvent.click(screen.getByRole('button', { name: 'Telegram' }))
  // No app picked: the button saves the check-in in a new chat, no drafts (11 Dec 2026).
  expect(
    screen.getByText('Saves a check-in. Pick X, LinkedIn or Telegram to write drafts too.'),
  ).toBeInTheDocument()
  await userEvent.type(screen.getByLabelText('What happened today?'), 'Hi{Enter}')
  expect(await screen.findByText('at /chat/t9 null')).toBeInTheDocument()
  expect(sent('POST /threads')[0]).toMatchObject({ text: 'Hi' })
})

test('"/save" saves the rest as a check-in even with apps picked (11 Dec 2026)', async () => {
  renderPage()
  await userEvent.type(screen.getByLabelText('What happened today?'), '/save Shipped the parser')
  expect(screen.getByRole('button', { name: 'Save check-in' })).toBeInTheDocument()
  await userEvent.keyboard('{Enter}')
  expect(await screen.findByText('at /chat/t9 null')).toBeInTheDocument()
  expect(sent('POST /threads')[0]).toMatchObject({ text: 'Shipped the parser' })
})

test('phone: the box is bare (no Options) and there are no recent drafts', async () => {
  screenIs('phone')
  drafts = [row({ id: 'd1', text: 'A recent one', status: 'draft' })]
  renderPage()
  expect(
    await screen.findByRole('button', { name: 'Quote: write an idea post' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Options' })).not.toBeInTheDocument()
  expect(screen.queryByText(/Recent drafts/)).not.toBeInTheDocument()
  expect(screen.getByPlaceholderText('What happened today?')).toBeInTheDocument()
})

test('phone: GitHub is the first idea button and fills the box with that day', async () => {
  screenIs('phone')
  githubDays = [{ day: '2026-11-19', lines: ['Merged a pull request in app: "Add search"'] }]
  renderPage()
  await userEvent.click(
    await screen.findByRole('button', { name: "GitHub · Thu 19 Nov: write about that day's work" }),
  )
  expect(screen.getByLabelText('What happened today?')).toHaveValue(
    'On GitHub on Thu 19 Nov:\n- Merged a pull request in app: "Add search"',
  )
})

test('Options links to each platform’s voice in Profile', async () => {
  renderPage()
  await userEvent.click(screen.getByRole('button', { name: 'Options' }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Your LinkedIn voice' }))
  expect(await screen.findByText(/at \/profile/)).toBeInTheDocument()
})

test('recent drafts: newest edit first, discarded left out, status in words', async () => {
  drafts = [
    row({ id: 'd1', text: 'Older post', status: 'approved', updated_at: '2026-11-20T10:00:00Z' }),
    row({ id: 'd2', text: 'Newest post\nsecond line', updated_at: '2026-11-29T10:00:00Z' }),
    row({ id: 'd3', text: 'Thrown away', status: 'discarded', updated_at: '2026-11-30T10:00:00Z' }),
  ]
  renderPage()
  const heading = await screen.findByRole('heading', { name: /Recent drafts/ })
  // Closed at first (3 Dec 2026): one row that says what's inside.
  const fold = within(heading).getByRole('button')
  expect(fold).toHaveAttribute('aria-expanded', 'false')
  expect(fold).toHaveTextContent('1 draft · 1 approved')
  await userEvent.click(fold)
  expect(fold).toHaveAttribute('aria-expanded', 'true')
  const list = within(heading.closest('section')!)
  const links = list
    .getAllByRole('link')
    .filter((l) => l.getAttribute('href')?.startsWith('/drafts/d'))
  expect(links.map((l) => l.getAttribute('href'))).toEqual(['/drafts/d2', '/drafts/d1'])
  expect(links[0]).toHaveTextContent('Newest post')
  expect(links[0]).not.toHaveTextContent('second line')
  expect(links[1]).toHaveTextContent('Approved')
  expect(list.queryByText('Thrown away')).not.toBeInTheDocument()
})

test('recent drafts remember being opened', async () => {
  drafts = [row({ id: 'd2', text: 'Newest post', updated_at: '2026-11-29T10:00:00Z' })]
  const { unmount } = renderPage()
  await userEvent.click(
    within(await screen.findByRole('heading', { name: /Recent drafts/ })).getByRole('button'),
  )
  unmount()
  renderPage()
  expect(
    within(await screen.findByRole('heading', { name: /Recent drafts/ })).getByRole('button'),
  ).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByRole('link', { name: /Newest post/ })).toHaveAttribute('href', '/drafts/d2')
})

test('one quiet row: the profession starter, and the GitHub line only with recent work (FR-59)', async () => {
  profession = 'developer'
  renderPage()
  expect(await screen.findByRole('button', { name: 'Today I shipped' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'A bug I fixed' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /GitHub/ })).not.toBeInTheDocument()
})

test('the GitHub line fills the box with that day, dated (FR-59)', async () => {
  githubDays = [{ day: '2026-11-19', lines: ['Merged a pull request in app: "Add search"'] }]
  renderPage()
  await userEvent.click(
    await screen.findByRole('button', { name: 'Write about your GitHub work on Thu 19 Nov' }),
  )
  expect(screen.getByLabelText('What happened today?')).toHaveValue(
    'On GitHub on Thu 19 Nov:\n- Merged a pull request in app: "Add search"',
  )
})

test('one tap on an idea starter writes that post for the picked platforms (FR-61)', async () => {
  localStorage.setItem('voxlace-platforms', JSON.stringify(['x']))
  renderPage()
  await userEvent.click(await screen.findByRole('button', { name: 'Quote: write an idea post' }))
  await vi.waitFor(() =>
    expect(sent('POST /ideas')).toEqual([{ starter: 'quote', platforms: ['x'] }]),
  )
  expect(await screen.findByText(/at \/chat\/t7/)).toBeInTheDocument()
})
