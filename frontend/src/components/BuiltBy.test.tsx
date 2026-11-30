import { render, screen } from '@testing-library/react'
import { BuiltBy } from './BuiltBy'

test('credits both makers, each linking to their site in a new tab', () => {
  render(<BuiltBy />)
  expect(screen.getByText(/Built by/)).toHaveTextContent('Built by Fetehadin.com and nezira.work')
  for (const [name, href] of [
    ['Fetehadin.com', 'https://fetehadin.com'],
    ['nezira.work', 'https://nezira.work'],
  ]) {
    const link = screen.getByRole('link', { name })
    expect(link).toHaveAttribute('href', href)
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  }
})
