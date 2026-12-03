import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { BehindProfile } from '../../lib/profileWindow'
import { beforeEach, vi } from 'vitest'
import type { PlatformInfo } from '../../api/platforms'
import type { Reminders } from '../../api/types'
import { routeApi, sent } from '../../test/fakeApi'
import { ProfilePage } from './ProfilePage'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

// About you has its own tests (AboutYou.test.tsx); here only the time zone above it matters.
vi.mock('./AboutYou', () => ({ AboutYou: () => null }))

const platformInfo = (over: Partial<PlatformInfo> = {}): PlatformInfo => ({
  platform: 'x',
  rules: { char_limit: 280, counting_rule: 'weighted', tone_notes: '', structure_notes: '' },
  effective_limit: 280,
  stats: {
    post_count: 0,
    thin: true,
    median_length: 0,
    median_lines: 0,
    emoji_share: 0,
    hashtag_share: 0,
    link_share: 0,
    question_share: 0,
    ethiopic_share: 0,
    top_hashtags: [],
  },
  voice_card: '',
  voice_card_updated_at: null,
  x_premium: false,
  premium_source: null,
  timing: 'international',
  timing_auto: true,
  regions: [],
  channel: null,
  ...over,
})

let reminders: Reminders
const platformOf = (path?: string) => (path ?? '').split('/')[2] as PlatformInfo['platform']
beforeEach(() => {
  vi.clearAllMocks()
  reminders = { enabled: false, days: [0, 1, 2, 3, 4], local_time: '18:00' }
  routeApi({
    'GET /me': () => ({
      id: 'u',
      email: 'a@b.c',
      admitted: true,
      privacy_accepted: true,
      timezone: 'Africa/Addis_Ababa',
    }),
    'PATCH /me': (b) => ({
      id: 'u',
      email: 'a@b.c',
      admitted: true,
      privacy_accepted: true,
      ...(b as object),
    }),
    'GET /me/reminders': () => reminders,
    'PUT /me/reminders': (b) => (reminders = b as Reminders),
    'GET /platforms/:p': (_b, _i, path) => platformInfo({ platform: platformOf(path) }),
    'PUT /platforms/:p/settings': (b, _i, path) => {
      const { timing_mode, regions } = b as { timing_mode?: string; regions?: string[] }
      return platformInfo({
        platform: platformOf(path),
        ...(timing_mode === 'local' && { timing: 'local', timing_auto: false }),
        ...(timing_mode === 'international' && { timing_auto: false }),
        ...(regions && { regions: regions as PlatformInfo['regions'] }),
      })
    },
    'GET /profile': () => ({ post_window_start: '08:00:00', post_window_end: '22:00:00' }),
    'PUT /profile': (b) => {
      const { post_window_start, post_window_end } = b as Record<string, string>
      return {
        post_window_start: `${post_window_start}:00`,
        post_window_end: `${post_window_end}:00`,
      }
    },
    'GET /platforms/:p/best-hours': () => ({
      platform: 'x',
      timezone: 'Africa/Addis_Ababa',
      source: 'studies',
      days: [{ date: '2026-12-07', scores: [], best: [9, 18] }],
    }),
  })
})

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <ProfilePage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('Profile floats as a window; Close goes back to the page behind it', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/profile']}>
        <BehindProfile.Provider value="/calendar">
          <Routes>
            <Route path="/profile" element={<ProfilePage />} />
            <Route path="/calendar" element={<p>The calendar</p>} />
          </Routes>
        </BehindProfile.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  const window = screen.getByRole('dialog', { name: 'Profile' })
  expect(window).toContainElement(screen.getByRole('tab', { name: 'About you' }))
  await userEvent.click(screen.getByRole('button', { name: 'Close' }))
  expect(await screen.findByText('The calendar')).toBeInTheDocument()
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('the tab comes from the address; an old tab link opens its new home', async () => {
  renderAt('/profile?tab=when')
  expect(screen.getByRole('tab', { name: 'Timing' })).toHaveAttribute('aria-selected', 'true')
  expect(await screen.findByRole('button', { name: 'Save reminders' })).toBeTruthy()
})

test('timing: each platform switches between International and Local; each tap saves', async () => {
  renderAt('/profile?tab=timing')
  const x = await screen.findByRole('group', { name: 'Timing for X' })
  expect(screen.getByRole('group', { name: 'Timing for Telegram' })).toBeTruthy()
  expect(within(x).getByRole('button', { name: 'International' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(screen.getAllByText(/picked this from the language of your posts/)).toHaveLength(3)
  await userEvent.click(within(x).getByRole('button', { name: 'Local' }))
  expect(sent('PUT /platforms/x/settings')).toEqual([{ timing_mode: 'local' }])
  expect(await screen.findByText(/Timed for where you live/)).toBeTruthy()
  await userEvent.click(screen.getByRole('button', { name: 'Let Voxlace choose' }))
  expect(sent('PUT /platforms/x/settings')[1]).toEqual({ timing_mode: 'auto' })
})

test('timing: region chips narrow International and save on tap', async () => {
  renderAt('/profile?tab=timing')
  const regions = await screen.findByRole('group', { name: 'Regions for LinkedIn' })
  await userEvent.click(within(regions).getByRole('button', { name: 'Americas' }))
  expect(sent('PUT /platforms/linkedin/settings')).toEqual([{ regions: ['americas'] }])
  expect(await screen.findByText(/Timed for readers in Americas\./)).toBeTruthy()
})

test('timing: the hours you can post are saved to the profile', async () => {
  renderAt('/profile?tab=timing')
  await userEvent.click(await screen.findByText('Hours you can post'))
  fireEvent.change(screen.getByLabelText('From'), { target: { value: '09:00' } })
  await userEvent.click(screen.getByRole('button', { name: 'Save hours' }))
  await vi.waitFor(() =>
    expect(sent('PUT /profile')).toEqual([
      { post_window_start: '09:00', post_window_end: '22:00' },
    ]),
  )
})

test('reminders: turn on, pick days and a time, save', async () => {
  renderAt('/profile?tab=when')
  await userEvent.click(await screen.findByLabelText('Remind me to check in'))
  await userEvent.click(screen.getByRole('button', { name: 'Fri' })) // off
  await userEvent.click(screen.getByRole('button', { name: 'Sat' })) // on
  fireEvent.change(screen.getByLabelText('At'), { target: { value: '20:30' } })
  await userEvent.click(screen.getByRole('button', { name: 'Save reminders' }))
  expect(await screen.findByText('Saved.')).toBeTruthy()
  expect(sent('PUT /me/reminders')[0]).toEqual({
    enabled: true,
    days: [0, 1, 2, 3, 5],
    local_time: '20:30',
  })
})

test('time zone: a new zone is saved; an unknown one is not', async () => {
  renderAt('/profile')
  const field = await screen.findByLabelText('Your time zone')
  await vi.waitFor(() => expect(field).toHaveValue('Africa/Addis_Ababa'))
  fireEvent.change(field, { target: { value: 'Nowhere/Land' } })
  expect(screen.getByRole('button', { name: 'Save time zone' })).toBeDisabled()
  fireEvent.change(field, { target: { value: 'Europe/Berlin' } })
  await userEvent.click(screen.getByRole('button', { name: 'Save time zone' }))
  await vi.waitFor(() => expect(sent('PATCH /me')).toEqual([{ timezone: 'Europe/Berlin' }]))
})
