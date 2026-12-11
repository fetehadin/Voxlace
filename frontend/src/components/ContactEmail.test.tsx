import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { ApiError } from '../api/client'
import { routeApi, sent } from '../test/fakeApi'
import { CONTACT_EMAIL, ContactEmail } from './ContactEmail'

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

const renderLink = () =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ContactEmail>Contact</ContactEmail>
    </QueryClientProvider>,
  )

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('link', { name: 'Contact' }))
  await user.type(screen.getByLabelText('Your email'), 'sam@example.com')
  await user.type(screen.getByLabelText('Message'), 'Hello')
  await user.click(screen.getByRole('button', { name: 'Send message' }))
}

test('Contact opens a form that sends the message, no mail app (11 Dec 2026)', async () => {
  const user = userEvent.setup()
  routeApi({ 'POST /contact': () => ({ sent: true }) })
  renderLink()
  // Without JavaScript it's still a plain mailto link.
  expect(screen.getByRole('link', { name: 'Contact' })).toHaveAttribute(
    'href',
    `mailto:${CONTACT_EMAIL}`,
  )
  await fill(user)
  expect(sent('POST /contact')).toEqual([{ email: 'sam@example.com', message: 'Hello' }])
  expect(await screen.findByText("Sent. We'll reply to sam@example.com.")).toBeInTheDocument()
})

test('when the form cannot send, it offers to copy the address and keeps the text', async () => {
  const user = userEvent.setup()
  routeApi({
    'POST /contact': () => {
      throw new ApiError(503, 'contact_unavailable', "Your message couldn't be sent.")
    },
  })
  renderLink()
  await fill(user)
  const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  await user.click(await screen.findByRole('button', { name: 'Copy our address instead' }))
  expect(write).toHaveBeenCalledWith(CONTACT_EMAIL)
  expect(await screen.findByText(`Copied ${CONTACT_EMAIL}`)).toBeInTheDocument()
  expect(screen.getByLabelText('Message')).toHaveValue('Hello')
})
