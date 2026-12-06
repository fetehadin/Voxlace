import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { routeApi, sent } from '../../test/fakeApi'
import { FixAfterEdit } from './FixAfterEdit'

vi.mock('../../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../api/client')>()),
  api: vi.fn(),
}))

test('"Fix mistakes after I edit" is on by default and can be turned off', async () => {
  routeApi({
    'GET /profile': () => ({ fix_after_edit: true }),
    'PUT /profile': (b) => b,
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <FixAfterEdit />
    </QueryClientProvider>,
  )
  const box = await screen.findByRole('checkbox', { name: /Fix mistakes after I edit/ })
  expect(box).toBeChecked()
  await userEvent.click(box)
  await vi.waitFor(() => expect(sent('PUT /profile')).toEqual([{ fix_after_edit: false }]))
})
