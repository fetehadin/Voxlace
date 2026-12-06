import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { api } from '../api/client'
import { Composer } from './Composer'

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

/** A fake microphone: start() records, stop() hands over one chunk of "audio". */
class FakeRecorder {
  static last: FakeRecorder
  state = 'inactive'
  mimeType = 'audio/webm;codecs=opus'
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onstop: (() => void) | null = null
  stream: { getTracks: () => Array<{ stop: () => void }> }
  constructor(stream: { getTracks: () => Array<{ stop: () => void }> }) {
    this.stream = stream
    FakeRecorder.last = this
  }
  start() {
    this.state = 'recording'
  }
  stop() {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['sound'], { type: this.mimeType }) })
    this.onstop?.()
  }
}

const micOff = vi.fn()
beforeEach(() => {
  vi.stubGlobal('MediaRecorder', FakeRecorder)
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => ({ getTracks: () => [{ stop: micOff }] })) },
  })
  vi.mocked(api).mockReset()
  micOff.mockReset()
})
afterEach(() => vi.unstubAllGlobals())

function Box({ start = '' }: { start?: string }) {
  const [text, setText] = useState(start)
  return (
    <Composer
      label="Message"
      value={text}
      onChange={setText}
      onSubmit={() => {}}
      canSubmit
      placeholder="…"
      sendLabel="Send"
      voice
    />
  )
}

const renderBox = (start?: string) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Box start={start} />
    </QueryClientProvider>,
  )

test('speak, stop, and the words land in the box to edit; nothing is sent (FR-60)', async () => {
  vi.mocked(api).mockResolvedValue({ text: 'Today I shipped the login page.', note: null })
  renderBox()
  await userEvent.click(screen.getByRole('button', { name: 'Speak instead of typing' }))
  await userEvent.click(await screen.findByRole('button', { name: /Stop recording, 0:00 of 2:00/ }))
  expect(await screen.findByLabelText('Message')).toHaveValue('Today I shipped the login page.')
  expect(micOff).toHaveBeenCalled() // the mic is let go
  const [path, init] = vi.mocked(api).mock.calls[0]
  expect(path).toBe('/transcribe')
  expect((init?.body as FormData).get('file')).toBeInstanceOf(Blob)
  expect(vi.mocked(api)).toHaveBeenCalledOnce() // only the recording: no draft is written
})

test('what was said joins what is already typed', async () => {
  vi.mocked(api).mockResolvedValue({ text: 'and wrote the tests', note: null })
  renderBox('Fixed the importer')
  await userEvent.click(screen.getByRole('button', { name: 'Speak instead of typing' }))
  await userEvent.click(await screen.findByRole('button', { name: /Stop recording/ }))
  expect(await screen.findByLabelText('Message')).toHaveValue(
    'Fixed the importer and wrote the tests',
  )
})

test('a backup transcription says to check the Amharic', async () => {
  vi.mocked(api).mockResolvedValue({
    text: 'ዛሬ',
    note: 'Transcribed with a backup. Check the Amharic.',
  })
  renderBox()
  await userEvent.click(screen.getByRole('button', { name: 'Speak instead of typing' }))
  await userEvent.click(await screen.findByRole('button', { name: /Stop recording/ }))
  expect(await screen.findByText('Transcribed with a backup. Check the Amharic.')).toBeVisible()
})

test('it stops by itself at two minutes', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  vi.mocked(api).mockResolvedValue({ text: 'long story', note: null })
  renderBox()
  await userEvent.click(screen.getByRole('button', { name: 'Speak instead of typing' }))
  await screen.findByRole('button', { name: /Stop recording/ })
  act(() => vi.advanceTimersByTime(120_000))
  expect(await screen.findByLabelText('Message')).toHaveValue('long story')
  vi.useRealTimers()
})

test('a blocked microphone says how to allow it', async () => {
  vi.mocked(navigator.mediaDevices.getUserMedia).mockRejectedValue(new Error('denied'))
  renderBox()
  await userEvent.click(screen.getByRole('button', { name: 'Speak instead of typing' }))
  expect(
    await screen.findByText('Allow the microphone in your browser to speak instead of typing.'),
  ).toBeVisible()
})

test('no microphone support, no button', () => {
  vi.stubGlobal('MediaRecorder', undefined)
  renderBox()
  expect(screen.queryByRole('button', { name: 'Speak instead of typing' })).toBeNull()
})
