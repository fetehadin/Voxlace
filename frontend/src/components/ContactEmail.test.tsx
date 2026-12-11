import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { vi } from 'vitest'
import { CONTACT_EMAIL, ContactEmail } from './ContactEmail'

test('Contact copies the address and says so, instead of opening a mail app', async () => {
  const user = userEvent.setup()
  const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
  render(<ContactEmail>Contact</ContactEmail>)
  const link = screen.getByRole('link', { name: 'Contact' })
  // Without JavaScript it's still a plain mailto link.
  expect(link).toHaveAttribute('href', `mailto:${CONTACT_EMAIL}`)
  await user.click(link)
  expect(write).toHaveBeenCalledWith(CONTACT_EMAIL)
  expect(await screen.findByText(`Copied ${CONTACT_EMAIL}`)).toBeInTheDocument()
})

test('if the browser will not copy, the address shows so it can be selected', async () => {
  const user = userEvent.setup()
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
  render(<ContactEmail>Contact</ContactEmail>)
  await user.click(screen.getByRole('link', { name: 'Contact' }))
  expect(await screen.findByText(CONTACT_EMAIL)).toBeInTheDocument()
})
