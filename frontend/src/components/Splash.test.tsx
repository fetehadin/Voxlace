import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { AppError, Splash } from './Splash'

test('opening shows the mark and tells screen readers, with no text on screen', () => {
  render(<Splash />)
  expect(screen.getByRole('status')).toHaveTextContent('Opening Voxlace')
  expect(screen.getByRole('img', { name: 'Voxlace' })).toBeInTheDocument()
})

test('a longer wait says what it is doing', () => {
  render(<Splash label="Saving the drafts you wrote as a guest" />)
  expect(screen.getByText('Saving the drafts you wrote as a guest…')).toBeVisible()
})

test("when the app can't open it says so, keeps the drafts safe, and offers Try again", () => {
  render(<AppError detail="The server is busy." />)
  const alert = screen.getByRole('alert')
  expect(alert).toHaveTextContent('Voxlace can’t open right now')
  expect(alert).toHaveTextContent('The server is busy. Your drafts are safe.')
  expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/')
})

test('a link that leads nowhere says so and offers Go home, not Try again', () => {
  render(<AppError missing />)
  expect(screen.getByRole('alert')).toHaveTextContent('This page doesn’t exist')
  expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Go home' })).toHaveAttribute('href', '/')
})
