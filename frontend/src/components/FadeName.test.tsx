import { render, screen } from '@testing-library/react'
import { FadeName } from './FadeName'

test('a long name fades at its end, a short one does not', () => {
  const width = vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(300)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(120)
  const { unmount } = render(<FadeName>A very long chat name that does not fit</FadeName>)
  expect(screen.getByText(/A very long/)).toHaveAttribute('data-cut')
  unmount()

  width.mockReturnValue(120)
  render(<FadeName>Short</FadeName>)
  expect(screen.getByText('Short')).not.toHaveAttribute('data-cut')
  vi.restoreAllMocks()
})
