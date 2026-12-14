import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Link } from 'react-router'
import { expect, test } from 'vitest'
import { Button, buttonVariants } from './button'
import { Chip } from './chip'
import { chip, primary, secondary, send } from '../../lib/ui'

// One Button and one Chip (audit P2-2): the same action looks the same on every screen.

test('a Button is a real button that never submits a form by accident', async () => {
  let submitted = false
  let clicked = false
  render(
    <form
      onSubmit={(e) => {
        e.preventDefault()
        submitted = true
      }}
    >
      <Button onClick={() => (clicked = true)}>Change time</Button>
    </form>,
  )
  const button = screen.getByRole('button', { name: 'Change time' })
  expect(button).toHaveAttribute('type', 'button')
  await userEvent.click(button)
  expect(clicked).toBe(true)
  expect(submitted).toBe(false)
})

test('the default Button is the outlined secondary at 40px; variants and sizes change it', () => {
  render(
    <>
      <Button>Change time</Button>
      <Button variant="success" size="sm">
        Send now
      </Button>
      <Button variant="danger">Delete forever</Button>
    </>,
  )
  const change = screen.getByRole('button', { name: 'Change time' })
  expect(change).toHaveClass('border-edge', 'min-h-10', 'px-4')
  const sendNow = screen.getByRole('button', { name: 'Send now' })
  expect(sendNow).toHaveClass('bg-success-soft', 'text-success', 'min-h-9', 'px-3')
  expect(sendNow).not.toHaveClass('min-h-10')
  expect(screen.getByRole('button', { name: 'Delete forever' })).toHaveClass('bg-danger')
})

test('a className passed in wins over the variant (cn merges, later wins)', () => {
  render(<Button className="px-5">Write a post</Button>)
  const button = screen.getByRole('button', { name: 'Write a post' })
  expect(button).toHaveClass('px-5')
  expect(button).not.toHaveClass('px-4')
})

test('asChild renders a link with the button look and keeps its accessible name', () => {
  render(
    <MemoryRouter>
      <Button asChild variant="primary">
        <Link to="/">Start a chat</Link>
      </Button>
    </MemoryRouter>,
  )
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
  const link = screen.getByRole('link', { name: 'Start a chat' })
  expect(link).toHaveAttribute('href', '/')
  expect(link).toHaveClass('bg-primary', 'text-on-primary')
  // Grows to 44px on touch screens like every button (index.css: a[data-button]).
  expect(link).toHaveAttribute('data-button')
})

test('the lib/ui recipes still match the variants, so screens not moved over look the same', () => {
  expect(primary).toContain('bg-primary')
  expect(secondary).toContain('border-edge')
  expect(send).toContain('bg-success-soft')
  expect(buttonVariants({ variant: 'ghost', size: 'sm' })).toContain('text-muted')
  expect(chip).toContain('border-line')
})

test('a toggle Chip says whether it is on with aria-pressed; an action chip does not', async () => {
  let n = 0
  render(
    <>
      <Chip on onClick={() => n++}>
        X
      </Chip>
      <Chip on={false}>LinkedIn</Chip>
      <Chip>Shorter</Chip>
    </>,
  )
  const on = screen.getByRole('button', { name: 'X', pressed: true })
  expect(on).toHaveClass('bg-primary', 'text-on-primary')
  await userEvent.click(on)
  expect(n).toBe(1)
  const off = screen.getByRole('button', { name: 'LinkedIn', pressed: false })
  expect(off).not.toHaveClass('bg-primary')
  expect(screen.getByRole('button', { name: 'Shorter' })).not.toHaveAttribute('aria-pressed')
})

test('a Chip comes in two sizes: sm by default, md for the Profile forms', () => {
  render(
    <>
      <Chip>Shorter</Chip>
      <Chip size="md" on={false}>
        Mon
      </Chip>
    </>,
  )
  expect(screen.getByRole('button', { name: 'Shorter' })).toHaveClass('min-h-9')
  expect(screen.getByRole('button', { name: 'Mon' })).toHaveClass('min-h-10', 'px-4')
})
