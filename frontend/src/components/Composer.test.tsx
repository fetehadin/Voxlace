import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Composer } from './Composer'

function Box() {
  const [text, setText] = useState('')
  return (
    <Composer
      label="What happened today?"
      value={text}
      onChange={setText}
      onSubmit={() => {}}
      canSubmit={Boolean(text)}
      placeholder="What happened today?"
      sendLabel="Write drafts"
      rows={2}
      platforms={{ value: ['x'], onChange: () => {} }}
    />
  )
}

// Tests run at phone width (no matchMedia match), like ChatGPT's box (owner, 11 Dec 2026).
test('on a phone the box starts one line with its buttons beside it, then grows without losing focus', async () => {
  render(<Box />)
  const box = screen.getByRole('textbox', { name: 'What happened today?' })
  expect(box).toHaveAttribute('rows', '1')
  const row = box.parentElement!
  expect(row).toContainElement(screen.getByRole('button', { name: 'Write drafts' }))
  expect(row).toHaveClass('flex')

  await userEvent.click(box)
  await userEvent.type(box, 'Shipped it{Shift>}{Enter}{/Shift}and more')
  expect(row).not.toHaveClass('flex') // the buttons moved under the text
  expect(screen.getByRole('textbox', { name: 'What happened today?' })).toBe(box)
  expect(box).toHaveFocus() // the same box: the keyboard stays up

  await userEvent.clear(box)
  expect(row).toHaveClass('flex')
})
