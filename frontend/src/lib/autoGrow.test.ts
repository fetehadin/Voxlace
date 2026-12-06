import { vi } from 'vitest'
import { grow } from './autoGrow'

test('without field-sizing, a sized box takes the height of its text; others are left alone', () => {
  vi.spyOn(CSS, 'supports').mockReturnValue(false) // as in Firefox
  const sized = document.createElement('textarea')
  sized.className = 'block [field-sizing:content]'
  Object.defineProperty(sized, 'scrollHeight', { value: 120 })
  grow(sized)
  expect(sized.style.height).toBe('120px')

  const plain = document.createElement('textarea')
  grow(plain)
  expect(plain.style.height).toBe('')
})
