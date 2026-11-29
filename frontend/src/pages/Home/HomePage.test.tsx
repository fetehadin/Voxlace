import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import { FAQ } from './homeContent'
import { HomePage } from './HomePage'

const renderHome = (still = false) =>
  render(
    <MemoryRouter>
      <HomePage still={still} />
    </MemoryRouter>,
  )

test('the motto leads, and every way in goes to the guest box or sign-up (FR-50)', () => {
  renderHome()
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(
    'Drafts in your voice.You approve every post.',
  )
  for (const link of screen.getAllByRole('link', { name: 'Try it free' }))
    expect(link).toHaveAttribute('href', '/try')
  for (const link of screen.getAllByRole('link', { name: 'Create an account' }))
    expect(link).toHaveAttribute('href', '/login')
  expect(screen.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
})

test('the app window says in words what it shows, for screen readers', () => {
  renderHome()
  const figure = screen.getByRole('figure')
  expect(figure.querySelector('figcaption')).toHaveTextContent(/Fixed the bug .* approved/)
  expect(figure.querySelector('[aria-hidden="true"]')).toBeInTheDocument()
})

test('each of the twelve questions opens to its answer', async () => {
  renderHome()
  const questions = within(screen.getByRole('region', { name: 'Questions' })).getAllByRole('group')
  expect(questions).toHaveLength(FAQ.length)
  const [q, a] = FAQ.find(([q]) => q === 'Does Voxlace ever post without me?')!
  await userEvent.click(screen.getByText(q))
  expect(screen.getByText(a)).toBeVisible()
})

test('only the live page moves; the prerendered copy is the finished scene', () => {
  const { container, unmount } = renderHome()
  expect(container.firstElementChild).toHaveClass('home-live')
  unmount()
  const still = renderHome(true).container.firstElementChild
  expect(still).not.toHaveClass('home-live')
  expect(still).toHaveAttribute('data-prerendered', 'home')
})
