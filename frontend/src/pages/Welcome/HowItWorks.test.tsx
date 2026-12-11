import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router'
import { beforeEach, vi } from 'vitest'
import { routeApi } from '../../test/fakeApi'
import { HowItWorks } from './HowItWorks'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

beforeEach(() => {
  localStorage.clear()
  routeApi({ 'GET /me': () => ({ id: 'u1', email: 'a@b.c' }) })
})

function renderIntro() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/welcome']}>
        <Routes>
          <Route path="/welcome" element={<HowItWorks />} />
          <Route path="/" element={<p>The new chat</p>} />
          <Route path="/import" element={<p>The import page</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

test('three cards teach the three ideas, then it remembers this account saw them', async () => {
  renderIntro()
  await screen.findByText('1 of 3')
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Say what you did today')
  await userEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('It learns your voice')
  expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  expect(screen.getByText(/The file is read once and deleted/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('You approve every post')
  expect(screen.getByText(/Nothing goes out until you do/)).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Import my posts first' }))
  expect(await screen.findByText('The import page')).toBeInTheDocument()
  expect(localStorage.getItem('voxlace-welcomed:u1')).toBe('1')
})

test('Back goes to the card before; Skip opens the app and remembers it', async () => {
  renderIntro()
  await screen.findByText('1 of 3')
  expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Next' }))
  await userEvent.click(screen.getByRole('button', { name: 'Back' }))
  expect(screen.getByText('1 of 3')).toBeInTheDocument()
  await userEvent.click(screen.getByRole('button', { name: 'Skip' }))
  expect(await screen.findByText('The new chat')).toBeInTheDocument()
  expect(localStorage.getItem('voxlace-welcomed:u1')).toBe('1')
})

test('a guest bringing drafts gets one way on: Open my drafts', async () => {
  localStorage.setItem(
    'voxlace-guest',
    JSON.stringify({ topic: 'Hi', drafts: [{ platform: 'x', text: 'Hi', receipt: 'r1' }] }),
  )
  renderIntro()
  await screen.findByText('1 of 3')
  await userEvent.click(screen.getByRole('button', { name: 'Next' }))
  await userEvent.click(screen.getByRole('button', { name: 'Next' }))
  expect(screen.getByRole('button', { name: 'Open my drafts' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Import my posts first' })).not.toBeInTheDocument()
})

test('arrow keys move between cards and Esc skips', async () => {
  renderIntro()
  await screen.findByText('1 of 3')
  await userEvent.keyboard('{ArrowRight}')
  expect(screen.getByText('2 of 3')).toBeInTheDocument()
  await userEvent.keyboard('{ArrowLeft}')
  expect(screen.getByText('1 of 3')).toBeInTheDocument()
  await userEvent.keyboard('{Escape}')
  expect(await screen.findByText('The new chat')).toBeInTheDocument()
})
