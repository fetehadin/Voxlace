import { render } from '@testing-library/react'
import { useScrollFade } from './useScrollFade'

function Row() {
  const fade = useScrollFade<HTMLDivElement>()
  return <div ref={fade} data-testid="row" className="scroll-row" />
}

test('a sideways row says which edges have more, and updates as it scrolls', () => {
  const { getByTestId } = render(<Row />)
  const row = getByTestId('row')
  Object.defineProperties(row, {
    clientWidth: { value: 300, configurable: true },
    scrollWidth: { value: 500, configurable: true },
  })
  row.scrollLeft = 0
  row.dispatchEvent(new Event('scroll'))
  expect(row.dataset.more).toBe('end')
  row.scrollLeft = 100
  row.dispatchEvent(new Event('scroll'))
  expect(row.dataset.more).toBe('start end')
  row.scrollLeft = 200
  row.dispatchEvent(new Event('scroll'))
  expect(row.dataset.more).toBe('start')
})
