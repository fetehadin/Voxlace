import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, vi } from 'vitest'
import { ApiError } from '../../api/client'
import type { DraftRow, Platform, Thread } from '../../api/types'
import { detail, row } from '../../test/drafts'
import { calls, routeApi, sent, type Handler } from '../../test/fakeApi'
import { dateIn } from '../../lib/time'
import { ThreadPage } from './ThreadPage'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

const card = (number: number, text: string, limit = 280) => ({
  version_id: `v${number}`,
  number,
  text,
  length: { count: text.length, limit, over: text.length > limit },
})

function makeThread(drafts: DraftRow[]): Thread {
  return {
    id: 't1',
    title: 'Finished the importer',
    checkin_id: 'c1',
    checkin_text: 'Finished the importer',
    created_at: '',
    updated_at: '',
    drafts,
    messages: [
      {
        id: 'm1',
        role: 'user',
        text: 'Finished the importer',
        draft_id: null,
        card: null,
        created_at: '',
      },
      ...(drafts.length
        ? [
            {
              id: 'm2',
              role: 'assistant' as const,
              text: '',
              draft_id: 'd1',
              card: card(1, 'First long version\nmore'),
              created_at: '',
            },
            {
              id: 'm3',
              role: 'user' as const,
              text: 'Make it shorter please',
              draft_id: 'd1',
              card: null,
              created_at: '',
            },
            {
              id: 'm4',
              role: 'assistant' as const,
              text: 'v2: Shorter',
              draft_id: 'd1',
              card: card(2, 'Shorter one'),
              created_at: '',
            },
          ]
        : []),
    ],
  }
}

const base = (): Record<string, Handler> => ({
  'GET /threads/:id': () => thread,
  'GET /me': () => ({ id: 'u1', email: 'fete@example.com', timezone: 'Africa/Addis_Ababa' }),
  'GET /platforms/telegram': () => ({ channel: null }),
  'POST /drafts/:id/revise': () => detail({ id: 'd1' }),
  'PATCH /drafts/:id': () => detail({ id: 'd1', status: 'published' }),
  'POST /drafts/:id/versions/:v/restore': () => detail({ id: 'd1' }),
  'GET /me/ai-keys': () => ({ enabled: false, providers: [], keys: [] }),
  'GET /github/recent': () => ({
    days: [{ day: '2026-11-19', lines: ['Merged a pull request in app: "Add search"'] }],
  }),
  'POST /drafts/:id/schedule': () => {
    // Relative to now: a fixed date turns into "passed" once the calendar reaches it.
    const tomorrow = new Date(Date.now() + 24 * 3600_000).toISOString()
    thread = makeThread([
      row({ id: 'd1', platform: 'x', status: 'approved', scheduled_for: tomorrow }),
    ])
    return {
      draft: thread.drafts[0],
      scheduled_for: tomorrow,
      rank: 1,
      reason: "your audience is in Addis Ababa · X's evening peak",
      warning: null,
    }
  },
  'POST /threads/:id/generate': (body) => ({
    ...makeThread([row({ id: 'd1', platform: 'x' })]),
    failures: (body as { platforms: string[] }).platforms.includes('linkedin')
      ? [{ platform: 'linkedin', code: 'ai_busy', message: 'The AI is busy right now.' }]
      : [],
  }),
})

let thread: Thread
beforeEach(() => {
  localStorage.clear()
  thread = makeThread([row({ id: 'd1', platform: 'x', text: 'Shorter one' })])
  routeApi(base())
})

const renderThread = (state?: unknown) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[{ pathname: '/chat/t1', state }]}>
        <Routes>
          <Route path="/chat/:id" element={<ThreadPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )

/** A screen at least 1280px wide: the canvas, with the drafts in a panel. */
function wideScreen() {
  const real = window.matchMedia
  window.matchMedia = ((q: string) => ({
    ...real(q),
    matches: q.includes('1280px'),
    addEventListener() {},
    removeEventListener() {},
  })) as typeof window.matchMedia
  return () => {
    window.matchMedia = real
  }
}

test('wide: the panel shows the newest version; older ones fold into the history (§4.1)', async () => {
  const restore = wideScreen()
  renderThread()
  expect(await screen.findByRole('heading', { name: 'Finished the importer' })).toBeInTheDocument()
  const panel = screen.getByRole('region', { name: 'Drafts' })
  const open = within(panel).getByRole('article', { name: 'X draft, version 2' })
  expect(open).toHaveTextContent('Shorter one')
  expect(open).toHaveTextContent('AI draft')
  const history = screen.getByRole('region', { name: 'History' })
  expect(within(history).getByRole('button', { name: /X draft · v1/ })).toHaveTextContent(
    'First long version',
  )
  expect(within(history).getByText('Make it shorter please')).toBeInTheDocument()
  // The newest version is in the panel; the chat keeps one line that it happened.
  expect(within(history).getByText(/X draft · v2/)).toBeInTheDocument()
  restore()
})

test('phone: each version appears under the message that asked for it (6 Dec 2026)', async () => {
  renderThread()
  const chat = await screen.findByRole('region', { name: 'Conversation' })
  expect(screen.queryByRole('region', { name: 'History' })).not.toBeInTheDocument()
  const items = within(chat).getAllByRole('listitem')
  expect(items.map((i) => i.textContent)).toEqual([
    expect.stringContaining('X draft · v1'),
    expect.stringContaining('Make it shorter please'),
    expect.stringContaining('Shorter one'),
  ])
  // Only the newest is live: it can be approved; the folded one can be restored.
  expect(within(items[2]).getByRole('article', { name: 'X draft, version 2' })).toBeInTheDocument()
  expect(within(items[0]).queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument()
})

test('phone: a change you typed shows as your message while it is written', async () => {
  routeApi({ ...base(), 'POST /drafts/:id/revise': () => new Promise(() => {}) })
  renderThread()
  const box = await screen.findByLabelText('Tell it what to change in the X draft')
  await userEvent.type(box, 'Use #voxlace only{Enter}')
  expect(await screen.findByText('Use #voxlace only')).toBeInTheDocument()
  expect(box).toHaveValue('')
})

test('asking the AI to change an approved post moves it back to drafts first (rule 4)', async () => {
  const tomorrow = new Date(Date.now() + 24 * 3600_000).toISOString()
  thread = makeThread([
    row({ id: 'd1', platform: 'x', status: 'approved', scheduled_for: tomorrow }),
  ])
  let status = 'approved'
  routeApi({
    ...base(),
    // A question would be answered; a change to an approved post comes back refused.
    'POST /drafts/:id/revise': () => {
      if (status === 'approved') throw new ApiError(409, 'not_editable', 'Move it back first.')
      return detail({ id: 'd1' })
    },
    'PATCH /drafts/:id': () => {
      status = 'draft'
      return detail({ id: 'd1', status: 'draft' })
    },
  })
  renderThread()
  const box = await screen.findByLabelText('Tell it what to change in the X draft')
  await userEvent.type(box, 'Shorter{Enter}')
  expect(await screen.findByText(/Changing it moves it back to drafts/)).toBeInTheDocument()
  expect(screen.queryByText(/Move it back first/)).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Move to drafts and change it' }))
  await vi.waitFor(() => expect(sent('PATCH /drafts/d1')).toEqual([{ status: 'draft' }]))
  await vi.waitFor(() => expect(sent('POST /drafts/d1/revise')).toHaveLength(2))
})

test('edited after approving: one tap approves it again for the time it had', async () => {
  const tomorrow = new Date(Date.now() + 24 * 3600_000)
  tomorrow.setUTCMinutes(0, 0, 0)
  const at = tomorrow.toISOString()
  thread = makeThread([row({ id: 'd1', platform: 'x', status: 'draft', scheduled_for: at })])
  renderThread()
  expect(await screen.findByText(/You changed it after approving/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: /^Approve for / }))
  await vi.waitFor(() => expect(sent('POST /drafts/d1/schedule')).toHaveLength(1))
  expect(sent('POST /drafts/d1/schedule')[0]).toMatchObject({ at })
})

test('a quick change under the draft revises it', async () => {
  renderThread()
  const open = await screen.findByRole('article', { name: 'X draft, version 2' })
  await userEvent.click(within(open).getByRole('button', { name: 'Punchier' }))
  await vi.waitFor(() =>
    expect(sent('POST /drafts/d1/revise')).toEqual([{ instruction: 'Punchier' }]),
  )
})

test('More holds the other changes and Translate, keyboard only (critique F29)', async () => {
  renderThread()
  const open = await screen.findByRole('article', { name: 'X draft, version 2' })
  // Two quick changes, Another version and More: the rest wait in the menu.
  expect(within(open).queryByRole('button', { name: 'Add a hook' })).not.toBeInTheDocument()
  within(open).getByRole('button', { name: 'More changes' }).focus()
  await userEvent.keyboard('{Enter}')
  const menu = await screen.findByRole('menu')
  expect(within(menu).getByRole('menuitem', { name: 'Add a hook' })).toBeInTheDocument()
  within(menu).getByRole('menuitem', { name: 'Translate' }).focus()
  await userEvent.keyboard('{ArrowRight}')
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Amharic' }))
  await vi.waitFor(() =>
    expect(sent('POST /drafts/d1/revise')).toEqual([
      {
        instruction:
          'Translate it into Amharic. Keep the meaning, the tone and about the same length.',
      },
    ]),
  )
})

test('the message box changes the open draft; Enter sends', async () => {
  renderThread()
  const box = await screen.findByLabelText('Tell it what to change in the X draft')
  await userEvent.type(box, 'Mention the 31 skipped posts{Enter}')
  await vi.waitFor(() =>
    expect(sent('POST /drafts/d1/revise')).toEqual([
      { instruction: 'Mention the 31 skipped posts' },
    ]),
  )
})

test('Undo goes back to the version before', async () => {
  renderThread()
  const open = await screen.findByRole('article', { name: 'X draft, version 2' })
  await userEvent.click(within(open).getByRole('button', { name: 'Undo' }))
  await vi.waitFor(() => expect(calls()).toContain('POST /drafts/d1/versions/v1/restore'))
})

test('nothing is handed off before approval; approve asks for one date and time (rule 4)', async () => {
  renderThread()
  const open = await screen.findByRole('article', { name: 'X draft, version 2' })
  expect(within(open).queryByRole('button', { name: 'Send now' })).not.toBeInTheDocument()
  // Copying the text is fine on a draft; handing it off (Send now) waits for Approve.
  expect(within(open).getByRole('button', { name: 'Copy text' })).toBeInTheDocument()
  await userEvent.click(within(open).getByRole('button', { name: 'Approve' }))
  await userEvent.click(within(open).getByRole('button', { name: 'Approve for this time' }))
  await vi.waitFor(() => expect(sent('POST /drafts/d1/schedule')).toHaveLength(1))
  expect(sent('POST /drafts/d1/schedule')[0]).toMatchObject({ at: expect.stringMatching(/Z$/) })
  // What happens at that time is said in words, not only in a tooltip (critique F2).
  expect(
    await within(open).findByText(/One tap opens X with your post ready; you press Post/),
  ).toBeInTheDocument()
  const tab = vi.spyOn(window, 'open').mockReturnValue(null)
  await userEvent.click(await within(open).findByRole('button', { name: 'Send now' }))
  expect(tab).toHaveBeenCalledOnce()
  tab.mockRestore()
  // Then the same question as Drafts, the calendar and the bell; yes marks it Posted.
  expect(await within(open).findByText('Did you post it?')).toBeInTheDocument()
  await userEvent.click(within(open).getByRole('button', { name: 'Yes, mark as posted' }))
  await vi.waitFor(() => expect(sent('PATCH /drafts/d1')).toEqual([{ status: 'published' }]))
})

test('arriving from the new-chat box writes straight away and reports a platform that failed', async () => {
  thread = makeThread([])
  renderThread({ write: ['x', 'linkedin'] })
  await vi.waitFor(() =>
    expect(sent('POST /threads/t1/generate')).toEqual([{ platforms: ['x', 'linkedin'] }]),
  )
  expect(await screen.findByRole('alert')).toHaveTextContent('LinkedIn: The AI is busy right now.')
})

test('a version for another platform that hit a busy AI can be tried again', async () => {
  let busy = true
  routeApi({
    ...base(),
    'POST /drafts/:id/convert': () => {
      if (busy) throw new ApiError(503, 'ai_unavailable', 'The AI is busy right now.')
      return thread
    },
  })
  renderThread()
  await userEvent.click(await screen.findByRole('button', { name: /^More for the/ }))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Make a LinkedIn version' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('The AI is busy right now.')
  busy = false
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
  await vi.waitFor(() =>
    expect(sent('POST /drafts/d1/convert')).toEqual([
      { platform: 'linkedin' },
      { platform: 'linkedin' },
    ]),
  )
  await vi.waitFor(() => expect(screen.queryByRole('alert')).toBeNull())
})

test('each draft shows as soon as it is written, while the others are still writing', async () => {
  thread = makeThread([])
  /** The thread with these drafts written, each with its first card. */
  const withDrafts = (...drafts: [string, Platform, string][]): Thread => {
    const t = makeThread([])
    return {
      ...t,
      drafts: drafts.map(([id, platform, text]) => row({ id, platform, text })),
      messages: [
        ...t.messages,
        ...drafts.map(([id, , text]) => ({
          id: `m-${id}`,
          role: 'assistant' as const,
          text: '',
          draft_id: id,
          card: card(1, text),
          created_at: '',
        })),
      ],
    }
  }
  let finish = () => {}
  routeApi({
    ...base(),
    'POST /threads/:id/generate': async (_body, _init, _path, onEvent) => {
      onEvent?.({ platform: 'linkedin', thread: withDrafts(['d2', 'linkedin', 'Ready first']) })
      await new Promise<void>((done) => (finish = done))
      return {
        done: true,
        thread: withDrafts(['d2', 'linkedin', 'Ready first'], ['d3', 'x', 'Ready second']),
      }
    },
  })
  renderThread({ write: ['x', 'linkedin'] })
  expect(await screen.findByText('Ready first')).toBeInTheDocument()
  expect(screen.queryByTestId('writing-linkedin')).toBeNull()
  expect(screen.getByTestId('writing-x')).toBeInTheDocument() // X is still being written
  act(() => finish())
  await vi.waitFor(() => expect(screen.queryByTestId('writing-x')).toBeNull())
  expect(screen.getByText('Ready second')).toBeInTheDocument()
})

test('a retry after a failure writes only the platform that failed', async () => {
  thread = makeThread([])
  renderThread({ write: ['x', 'linkedin'] })
  await userEvent.click(await screen.findByRole('button', { name: 'Try LinkedIn again' }))
  expect(sent('POST /threads/t1/generate').at(-1)).toEqual({ platforms: ['linkedin'] })
})

test('a chat with no drafts says what appears there and offers one action', async () => {
  thread = makeThread([])
  localStorage.setItem('voxlace-platforms', JSON.stringify(['telegram']))
  renderThread()
  expect(await screen.findByText('Your drafts appear here')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Write drafts' }))
  expect(sent('POST /threads/t1/generate')).toEqual([{ platforms: ['telegram'] }])
})

test('the check-in that opens a chat can be edited there (FR-6)', async () => {
  thread = makeThread([])
  routeApi({
    'GET /threads/:id': () => thread,
    'GET /me': () => ({ id: 'u1', email: 'fete@example.com' }),
    'GET /platforms/telegram': () => ({ channel: null }),
    'PATCH /checkins/:id': (b) => {
      thread = { ...thread, checkin_text: (b as { text: string }).text }
      return { id: 'c1', ...(b as object) }
    },
  })
  renderThread()
  await userEvent.click(await screen.findByRole('button', { name: 'Edit check-in' }))
  const box = screen.getByLabelText('Check-in text')
  await userEvent.clear(box)
  await userEvent.type(box, 'Finished the importer and its tests')
  await userEvent.click(screen.getByRole('button', { name: 'Save check-in' }))
  expect(sent('PATCH /checkins/c1')).toEqual([{ text: 'Finished the importer and its tests' }])
  expect(await screen.findByText('Finished the importer and its tests')).toBeInTheDocument()
})

test('editing the check-in of a chat with drafts writes new ones for its platforms (FR-6, FR-8)', async () => {
  thread = makeThread([
    row({ id: 'd1', platform: 'x' }),
    row({ id: 'd2', platform: 'telegram' }),
    row({ id: 'd3', platform: 'linkedin', status: 'discarded' }),
  ])
  routeApi({
    ...base(),
    'PATCH /checkins/:id': (b) => {
      thread = { ...thread, checkin_text: (b as { text: string }).text }
      return { id: 'c1', ...(b as object) }
    },
  })
  renderThread()
  await userEvent.click(await screen.findByRole('button', { name: 'Edit check-in' }))
  // Unchanged text just closes the box: nothing is written again.
  await userEvent.click(screen.getByRole('button', { name: 'Save and write new drafts' }))
  expect(sent('PATCH /checkins/c1')).toEqual([])
  expect(sent('POST /threads/t1/generate')).toEqual([])

  await userEvent.click(screen.getByRole('button', { name: 'Edit check-in' }))
  const box = screen.getByLabelText('Check-in text')
  await userEvent.clear(box)
  await userEvent.type(box, 'Finished the importer and its tests')
  await userEvent.click(screen.getByRole('button', { name: 'Save and write new drafts' }))
  expect(sent('PATCH /checkins/c1')).toEqual([{ text: 'Finished the importer and its tests' }])
  // A discarded draft's platform is not written again.
  await vi.waitFor(() =>
    expect(sent('POST /threads/t1/generate')).toEqual([{ platforms: ['x', 'telegram'] }]),
  )
})

test('with the bot connected, an approved Telegram draft is posted on one click (FR-36)', async () => {
  const tomorrow = new Date(Date.now() + 24 * 3600_000).toISOString()
  thread = makeThread([
    row({ id: 'd1', platform: 'telegram', status: 'approved', scheduled_for: tomorrow }),
  ])
  routeApi({
    'GET /threads/:id': () => thread,
    'GET /me': () => ({ id: 'u1', email: 'fete@example.com' }),
    'GET /platforms/telegram': () => ({ channel: null }),
    'GET /telegram': () => ({
      enabled: true,
      bot_username: 'VoxlaceBot',
      linked: true,
      tg_username: 'fete',
      channel: { title: 'FeteScript', username: 'fetescript', can_post: true },
      connect_url: null,
    }),
    'POST /drafts/:id/publish': () => detail({ id: 'd1', status: 'published' }),
  })
  renderThread()
  const open = await screen.findByRole('article', { name: 'Telegram draft, version 2' })
  expect(await within(open).findByText(/Posts to FeteScript/)).toBeInTheDocument()
  await userEvent.click(within(open).getByRole('button', { name: 'Send now' }))
  await vi.waitFor(() => expect(calls()).toContain('POST /drafts/d1/publish'))
})

test('a post the bot could not send says why, and can still be posted now (ADR 0001)', async () => {
  thread = makeThread([
    row({
      id: 'd1',
      platform: 'telegram',
      status: 'approved',
      bot_error: 'Make @VoxlaceBot an admin with “Post messages” again.',
    }),
  ])
  routeApi({
    'GET /threads/:id': () => thread,
    'GET /me': () => ({ id: 'u1', email: 'fete@example.com' }),
    'GET /platforms/telegram': () => ({ channel: null }),
    'GET /telegram': () => ({
      enabled: true,
      bot_username: 'VoxlaceBot',
      linked: true,
      tg_username: 'fete',
      channel: { title: 'FeteScript', username: 'fetescript', can_post: true },
      connect_url: null,
    }),
  })
  renderThread()
  const open = await screen.findByRole('article', { name: 'Telegram draft, version 2' })
  expect(
    await within(open).findByText(/The bot couldn't post it: Make @VoxlaceBot/),
  ).toBeInTheDocument()
  expect(within(open).getByRole('button', { name: 'Send now' })).toBeInTheDocument()
  expect(open.querySelector('[data-thread]')).not.toBeInTheDocument() // no thread when it failed
})

test('a typed time fills the picker, is repeated in words, and goes out as UTC (FR-52)', async () => {
  renderThread()
  const open = await screen.findByRole('article', { name: 'X draft, version 2' })
  await userEvent.click(within(open).getByRole('button', { name: 'Approve' }))
  await userEvent.type(within(open).getByLabelText('Type it, or pick below'), 'tomorrow 18:00')
  expect(within(open).getByText(/18:00/)).toBeInTheDocument()
  expect(within(open).getByText('your time')).toBeInTheDocument()
  await userEvent.click(within(open).getByRole('button', { name: 'Approve for this time' }))
  await vi.waitFor(() => expect(sent('POST /drafts/d1/schedule')).toHaveLength(1))
  const tomorrow = dateIn(new Date(Date.now() + 86_400_000), 'Africa/Addis_Ababa')
  // 18:00 in Addis Ababa (UTC+3) is 15:00 UTC (rule 6).
  expect(sent('POST /drafts/d1/schedule')[0]).toMatchObject({ at: `${tomorrow}T15:00:00.000Z` })
})

test('a typed time it does not understand says so and changes nothing', async () => {
  renderThread()
  const open = await screen.findByRole('article', { name: 'X draft, version 2' })
  await userEvent.click(within(open).getByRole('button', { name: 'Approve' }))
  await userEvent.type(within(open).getByLabelText('Type it, or pick below'), 'whenever')
  expect(within(open).getByText(/Not sure what that means/)).toBeInTheDocument()
})

test('Enter on typed text it cannot read approves nothing (FR-52)', async () => {
  renderThread()
  const open = await screen.findByRole('article', { name: 'X draft, version 2' })
  await userEvent.click(within(open).getByRole('button', { name: 'Approve' }))
  const box = within(open).getByLabelText('Type it, or pick below')
  await userEvent.type(box, 'tomorrow')
  await userEvent.type(box, ' blah{Enter}')
  expect(within(open).getByText(/Not sure what that means/)).toBeInTheDocument()
  expect(within(open).getByRole('button', { name: 'Approve for this time' })).toBeDisabled()
  expect(sent('POST /drafts/d1/schedule')).toHaveLength(0)
})

test('an approved post can be edited by hand; AI changes wait until it is a draft again', async () => {
  const tomorrow = new Date(Date.now() + 24 * 3600_000).toISOString()
  thread = makeThread([
    row({ id: 'd1', platform: 'x', status: 'approved', scheduled_for: tomorrow }),
  ])
  renderThread()
  const open = await screen.findByRole('article', { name: 'X draft, version 2' })
  // AI changes and Undo would make text you haven't approved (rule 4): not offered here.
  expect(within(open).queryByRole('group', { name: 'Quick changes' })).not.toBeInTheDocument()
  await userEvent.click(within(open).getByRole('button', { name: 'Edit by hand' }))
  const box = within(open).getByLabelText('Edit the X draft')
  await userEvent.clear(box)
  await userEvent.type(box, 'My own words')
  await userEvent.click(within(open).getByRole('button', { name: 'Save edit' }))
  await vi.waitFor(() => expect(sent('PATCH /drafts/d1')).toEqual([{ text: 'My own words' }]))
})

test('an approved post has Copy text: it puts the text on the clipboard and says Copied', async () => {
  const tomorrow = new Date(Date.now() + 24 * 3600_000).toISOString()
  thread = makeThread([
    row({ id: 'd1', platform: 'x', status: 'approved', scheduled_for: tomorrow }),
  ])
  const user = userEvent.setup()
  renderThread()
  const open = await screen.findByRole('article', { name: 'X draft, version 2' })
  await user.click(within(open).getByRole('button', { name: 'Copy text' }))
  expect(await navigator.clipboard.readText()).toBe('Shorter one')
  expect(within(open).getByRole('button', { name: 'Copied' })).toBeInTheDocument()
  // While the plan stands, the line above it is the thread (DESIGN.md §4.5).
  expect(open.querySelector('[data-thread]')).toBeInTheDocument()
})

test('Approve and send approves the draft with no time and hands it off in the same click', async () => {
  renderThread()
  const open = await screen.findByRole('article', { name: 'X draft, version 2' })
  const tab = vi.spyOn(window, 'open').mockReturnValue(null)
  await userEvent.click(within(open).getByRole('button', { name: 'Approve and send' }))
  expect(tab).toHaveBeenCalledOnce() // inside the click, so no pop-up blocker
  expect(String(tab.mock.calls[0][0])).toContain('x.com/intent')
  tab.mockRestore()
  await vi.waitFor(() =>
    expect(sent('PATCH /drafts/d1')[0]).toEqual({ status: 'approved', scheduled_for: null }),
  )
})

describe('a check-in too thin to write from (FR-59)', () => {
  const asked = () => ({
    ...makeThread([]),
    question: { kind: 'shipped' as const, text: 'What did you ship, and who is it for?' },
  })

  beforeEach(() => {
    thread = makeThread([])
    routeApi({
      'GET /threads/:id': () => thread,
      'GET /me': () => ({ id: 'u1', email: 'fete@example.com', timezone: 'UTC' }),
      'GET /platforms/telegram': () => ({ channel: null }),
      'GET /me/ai-keys': () => ({ enabled: false, providers: [], keys: [] }),
      'GET /github/recent': () => ({
        days: [{ day: '2026-11-19', lines: ['Merged a pull request in app: "Add search"'] }],
      }),
      'POST /threads/:id/generate': (body) =>
        (body as { answer?: string; anyway?: boolean }).answer ||
        (body as { anyway?: boolean }).anyway
          ? makeThread([row({ id: 'd1', platform: 'x' })])
          : asked(),
    })
  })

  test('asks one question instead of writing drafts that guess', async () => {
    renderThread({ write: ['x'] })
    expect(await screen.findByText('What did you ship, and who is it for?')).toBeInTheDocument()
    expect(screen.queryByText('Your drafts appear here')).not.toBeInTheDocument()
  })

  test('the answer is sent with the same platforms', async () => {
    renderThread({ write: ['x'] })
    await userEvent.type(await screen.findByLabelText('Your answer'), 'The login page{Enter}')
    await vi.waitFor(() =>
      expect(sent('POST /threads/t1/generate').at(-1)).toEqual({
        platforms: ['x'],
        answer: 'The login page',
      }),
    )
  })

  test('a recent GitHub day answers it, with its date', async () => {
    renderThread({ write: ['x'] })
    await userEvent.click(await screen.findByRole('button', { name: 'Use GitHub · Thu 19 Nov' }))
    expect(sent('POST /threads/t1/generate').at(-1)).toEqual({
      platforms: ['x'],
      answer: 'On GitHub on Thu 19 Nov:\n- Merged a pull request in app: "Add search"',
    })
  })

  test('or write from the profile anyway', async () => {
    renderThread({ write: ['x'] })
    await userEvent.click(
      await screen.findByRole('button', { name: 'Write from my profile anyway' }),
    )
    expect(sent('POST /threads/t1/generate').at(-1)).toEqual({ platforms: ['x'], anyway: true })
  })
})

test('a hand edit with fixed mistakes says how many, shows them, and can be undone', async () => {
  const fixed = { ...card(2, 'I shipped the importer'), typed_text: 'I shiped teh importer' }
  thread.messages[3] = { ...thread.messages[3], card: { ...fixed, fix: 'fixed' as const } }
  routeApi({ ...base(), 'POST /drafts/:id/versions/:v/undo-fixes': () => detail({ id: 'd1' }) })
  renderThread()
  expect(await screen.findByText(/Fixed 2 mistakes$/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Show changes' }))
  expect(screen.getByText('shiped', { selector: 'del' })).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Undo fixes' }))
  await vi.waitFor(() => expect(calls()).toContain('POST /drafts/d1/versions/v2/undo-fixes'))
})

describe('two drafts for one platform (audit P2-3)', () => {
  // The check-in was edited after the first drafts, so X has an older and a newer draft.
  function twoXDrafts(): Thread {
    const msg = (id: string, draft: string, n: number, text: string) => ({
      id,
      role: 'assistant' as const,
      text: '',
      draft_id: draft,
      card: card(n, text),
      created_at: '',
    })
    return {
      ...makeThread([]),
      drafts: [
        row({ id: 'd1', platform: 'x', text: 'Importer done', created_at: '2026-10-22T09:00:00Z' }),
        row({ id: 'd2', platform: 'telegram', created_at: '2026-10-22T09:00:00Z' }),
        row({ id: 'd3', platform: 'x', text: 'Tests too', created_at: '2026-10-22T11:30:00Z' }),
      ],
      messages: [
        makeThread([]).messages[0],
        msg('m2', 'd1', 1, 'Importer done at last'),
        msg('m3', 'd2', 1, 'Small win today'),
        msg('m4', 'd3', 1, 'Importer and its tests are done'),
      ],
    }
  }

  let restore = () => {}
  beforeEach(() => {
    thread = twoXDrafts()
  })
  afterEach(() => restore())

  test('one tab per platform; a switcher inside picks the draft', async () => {
    restore = wideScreen()
    renderThread()
    const panel = await screen.findByRole('region', { name: 'Drafts' })
    const tabs = within(panel).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual([
      expect.stringContaining('X, 2 drafts'),
      expect.stringContaining('Telegram'),
    ])
    await userEvent.click(tabs[0])
    // Each tab controls a rendered panel (Radix tabs).
    expect(document.getElementById(tabs[0].getAttribute('aria-controls')!)).toBeInTheDocument()
    const group = within(panel).getByRole('group', { name: 'X drafts in this chat' })
    const [first, second] = within(group).getAllByRole('button')
    expect(first).toHaveTextContent(/Draft 1 · Thu 12:00/)
    expect(second).toHaveTextContent(/Draft 2 · Thu 14:30/)
    // The first X draft opens (the first draft of the chat), and the switcher says so.
    expect(first).toHaveAttribute('aria-pressed', 'true')
    expect(within(panel).getByRole('article')).toHaveTextContent('Importer done at last')

    await userEvent.click(second)
    expect(second).toHaveAttribute('aria-pressed', 'true')
    expect(within(panel).getByRole('article')).toHaveTextContent('Importer and its tests')

    // Away to Telegram and back: the X draft you had open is still the one shown.
    await userEvent.click(within(panel).getByRole('tab', { name: 'Telegram' }))
    expect(within(panel).queryByRole('group', { name: /drafts in this chat/ })).toBeNull()
    await userEvent.click(within(panel).getByRole('tab', { name: /^X/ }))
    expect(within(panel).getByRole('article')).toHaveTextContent('Importer and its tests')
  })

  test('the switcher works from the keyboard and Approve acts on the picked draft', async () => {
    restore = wideScreen()
    renderThread()
    const panel = await screen.findByRole('region', { name: 'Drafts' })
    const group = within(panel).getByRole('group', { name: 'X drafts in this chat' })
    within(group).getAllByRole('button')[1].focus()
    await userEvent.keyboard('{Enter}')
    const open = within(panel).getByRole('article')
    await userEvent.click(within(open).getByRole('button', { name: 'Approve' }))
    await userEvent.click(within(open).getByRole('button', { name: 'Approve for this time' }))
    await vi.waitFor(() => expect(sent('POST /drafts/d3/schedule')).toHaveLength(1))
    expect(sent('POST /drafts/d1/schedule')).toEqual([])
  })

  test('History tells the two X drafts apart by time and first words', async () => {
    restore = wideScreen()
    renderThread()
    const history = await screen.findByRole('region', { name: 'History' })
    // In the account's zone (Addis Ababa), once the account has loaded: until then the
    // labels use the machine's own zone, so read them after it arrives (CI runs in UTC).
    await vi.waitFor(() =>
      expect(
        within(history)
          .getAllByRole('listitem')
          .map((li) => li.textContent)
          .filter((t) => t?.startsWith('X')),
      ).toEqual([
        'X draft 1 · Thu 12:00 · v1Importer done at last',
        'X draft 2 · Thu 14:30 · v1Importer and its tests are done',
      ]),
    )
    // Telegram has one draft, so its line stays short.
    expect(within(history).getByText('Telegram draft · v1')).toBeInTheDocument()
  })

  test('phone: Replying to names each X draft by its time', async () => {
    renderThread()
    await userEvent.click(await screen.findByRole('button', { name: /^Replying to/ }))
    const items = screen.getAllByRole('menuitem').map((i) => i.textContent)
    expect(items).toEqual([
      'The X draft 1 · Thu 12:00',
      'The Telegram draft',
      'The X draft 2 · Thu 14:30',
    ])
  })
})
