import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, vi } from 'vitest'
import { routeApi } from '../test/fakeApi'
import { PageBar, TopBar, TopBarProvider } from './TopBar'

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

const realMatchMedia = window.matchMedia
afterEach(() => {
  window.matchMedia = realMatchMedia
})

/** Pretend the window is wide (768px and up) or a phone. */
function setWide(wide: boolean) {
  window.matchMedia = (query: string) =>
    ({
      matches: wide,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList
}

const renderAt = (path: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={[path]}>
        <TopBarProvider>
          <TopBar />
          <main data-testid="page">
            <PageBar>
              <h1>Calendar</h1>
            </PageBar>
          </main>
        </TopBarProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )

test('on a wide screen the page heading lives in the fixed bar, said once (DESIGN §2)', () => {
  setWide(true)
  renderAt('/calendar')
  expect(screen.getByTestId('top-bar')).toContainElement(screen.getByRole('heading'))
  expect(screen.getAllByRole('heading', { name: 'Calendar' })).toHaveLength(1)
})

test('on a phone the heading stays at the top of the page', () => {
  setWide(false)
  renderAt('/calendar')
  expect(screen.getByTestId('page')).toContainElement(screen.getByRole('heading'))
})

test('a chat shows its own title in the bar', async () => {
  routeApi({
    'GET /threads/t1': () => ({ id: 't1', title: 'Finished the importer', messages: [] }),
  })
  setWide(true)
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
