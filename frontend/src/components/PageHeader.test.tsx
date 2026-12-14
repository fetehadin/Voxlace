import { render, screen } from '@testing-library/react'
import { afterEach } from 'vitest'
import { PageHeader } from './PageHeader'
import { TopBar, TopBarProvider } from './TopBar'
import { MemoryRouter } from 'react-router'
import { Button } from './ui/button'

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

const renderHeader = (header: React.ReactNode) =>
  render(
    <MemoryRouter initialEntries={['/drafts/x']}>
      <TopBarProvider>
        <TopBar />
        <main data-testid="page">{header}</main>
      </TopBarProvider>
    </MemoryRouter>,
  )

test("the title is the page's one h1", () => {
  setWide(false)
  renderHeader(<PageHeader title="Past check-ins" />)
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1, name: 'Past check-ins' })).toBeInTheDocument()
})

test('on a wide screen the title and action sit in the top bar, the subtitle in the page', () => {
  setWide(true)
  renderHeader(
    <PageHeader
      title="Chats"
      subtitle="Every chat in one place."
      action={<Button>New chat</Button>}
    />,
  )
  const bar = screen.getByTestId('top-bar')
  expect(bar).toContainElement(screen.getByRole('heading', { level: 1, name: 'Chats' }))
  expect(bar).toContainElement(screen.getByRole('button', { name: 'New chat' }))
  const subtitle = screen.getByText('Every chat in one place.')
  expect(bar).not.toContainElement(subtitle)
  expect(screen.getByTestId('page')).toContainElement(subtitle)
  expect(subtitle).toHaveClass('text-muted')
})

test('on a phone everything stays at the top of the page', () => {
  setWide(false)
  renderHeader(<PageHeader title="Calendar" action={<Button>Today</Button>} />)
  const page = screen.getByTestId('page')
  expect(page).toContainElement(screen.getByRole('heading', { level: 1, name: 'Calendar' }))
  expect(page).toContainElement(screen.getByRole('button', { name: 'Today' }))
})

test('no subtitle and no action draw nothing extra', () => {
  setWide(false)
  const { container } = renderHeader(<PageHeader title="Admin" />)
  expect(container.querySelectorAll('p')).toHaveLength(0)
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})
