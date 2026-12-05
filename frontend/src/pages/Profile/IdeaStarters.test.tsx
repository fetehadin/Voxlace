import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { routeApi, sent } from '../../test/fakeApi'
import { IdeaStarters } from './IdeaStarters'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

const options = ['Quote', 'Fact', 'Resource', 'Tip', 'Myth', 'Book', 'Tool', 'Question'].map(
  (label) => ({ key: label.toLowerCase(), label }),
)
let saved = { idea_starters: ['quote', 'fact', 'resource', 'tip'], custom_starters: [] as string[] }
beforeEach(() => {
  saved = { idea_starters: ['quote', 'fact', 'resource', 'tip'], custom_starters: [] }
  routeApi({
    'GET /profile': () => saved,
    'GET /ideas/starters': () => ({ chips: [], options }),
    'PUT /profile': (b) => (saved = { ...saved, ...(b as object) }),
  })
})

const renderIt = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <IdeaStarters />
    </QueryClientProvider>,
  )

test('four are picked by default; a fifth waits until one is taken off (FR-61)', async () => {
  renderIt()
  expect(await screen.findByRole('button', { name: 'Quote' })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  expect(screen.getByRole('button', { name: 'Myth' })).toBeDisabled()
  await userEvent.click(screen.getByRole('button', { name: 'Tip' }))
  await userEvent.click(screen.getByRole('button', { name: 'Myth' }))
  expect(screen.getByRole('button', { name: 'Myth' })).toHaveAttribute('aria-pressed', 'true')
})

test('saves the picks and up to two of your own', async () => {
  renderIt()
  await userEvent.click(await screen.findByRole('button', { name: 'Tip' }))
  await userEvent.click(screen.getByRole('button', { name: 'Book' }))
  await userEvent.type(screen.getByLabelText('Your own starter 1'), 'A lesson from my classroom')
  await userEvent.click(screen.getByRole('button', { name: 'Save starters' }))
  await vi.waitFor(() =>
    expect(sent('PUT /profile')).toEqual([
      {
        idea_starters: ['quote', 'fact', 'resource', 'book'],
        custom_starters: ['A lesson from my classroom'],
      },
    ]),
  )
})
