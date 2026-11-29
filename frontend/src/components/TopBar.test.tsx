import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { vi } from 'vitest'
import { routeApi } from '../test/fakeApi'
import { TopBar } from './TopBar'

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <TopBar />
      </MemoryRouter>
    </QueryClientProvider>,
  )

test('the top bar names the page, and a chat by its own title (DESIGN §2)', async () => {
  routeApi({
    'GET /threads/t1': () => ({ id: 't1', title: 'Finished the importer', messages: [] }),
  })
  renderAt('/calendar')
  expect(screen.getByTestId('top-bar')).toHaveTextContent('Calendar')
  renderAt('/chat/t1')
  expect(await screen.findByText('Finished the importer')).toBeInTheDocument()
})

test('a hairline shows only once the page has scrolled under the bar', () => {
  renderAt('/profile')
  const bar = screen.getByTestId('top-bar')
  expect(bar).toHaveClass('border-transparent')
  act(() => {
    window.scrollY = 120
    window.dispatchEvent(new Event('scroll'))
  })
  expect(bar).toHaveClass('border-line')
  act(() => {
    window.scrollY = 0
    window.dispatchEvent(new Event('scroll'))
  })
})
