import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { AudienceChips } from './AudienceChips'

function Harness({ start = [] as string[] }) {
  const [value, setValue] = useState(start)
  return (
    <>
      <AudienceChips id="a" value={value} onChange={setValue} />
      <output>{value.join(',')}</output>
    </>
  )
}

test('chips toggle on and off', async () => {
  render(<Harness />)
  await userEvent.click(screen.getByRole('button', { name: 'Founders' }))
  expect(screen.getByRole('status')).toHaveTextContent('founders')
  await userEvent.click(screen.getByRole('button', { name: 'Founders' }))
  expect(screen.getByRole('status')).toHaveTextContent('')
})

test('Other adds your own words once (any case) and they can be removed', async () => {
  render(<Harness />)
  const other = screen.getByLabelText('Other readers')
  await userEvent.type(other, '  Nurses  ')
  await userEvent.click(screen.getByRole('button', { name: 'Add' }))
  await userEvent.type(other, 'nurses{Enter}')
  expect(screen.getByRole('status')).toHaveTextContent(/^Nurses$/)
  await userEvent.click(screen.getByRole('button', { name: 'Remove Nurses' }))
  expect(screen.getByRole('status')).toHaveTextContent('')
})

test('at ten answers the Other field goes away', () => {
  render(<Harness start={Array.from({ length: 10 }, (_, i) => `group ${i}`)} />)
  expect(screen.queryByLabelText('Other readers')).toBeNull()
})
