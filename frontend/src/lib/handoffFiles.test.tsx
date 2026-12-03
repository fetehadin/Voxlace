import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { beforeEach, vi } from 'vitest'
import { usePublishDraft } from '../api/telegram'
import type { Attachment } from '../api/types'
import { api } from '../api/client'
import { row } from '../test/drafts'
import { blobsFor, keep, memoryStore, setStore } from './attachments'
import { handOff } from './handoff'

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

const shot: Attachment = {
  id: 'p1',
  kind: 'picture',
  content_type: 'image/png',
  bytes: 4,
  file_name: 'shot.png',
  sha256: 'ab'.repeat(32),
}
const here = (meta: Attachment) =>
  keep({ meta, blob: new Blob(['png!'], { type: meta.content_type }), addedAt: 0, drafts: ['d1'] })

const write = vi.fn(async (_items: unknown) => {})

beforeEach(() => {
  setStore(memoryStore())
  write.mockClear()
  Object.assign(navigator, { clipboard: { write, writeText: vi.fn(async () => {}) } })
  vi.stubGlobal(
    'ClipboardItem',
    class {
      items: Record<string, Promise<Blob>>
      constructor(items: Record<string, Promise<Blob>>) {
        this.items = items
      }
    },
  )
  vi.spyOn(window, 'open').mockImplementation(() => null)
})

test('Open in X puts the first picture on the clipboard and opens X with the text', async () => {
  await here(shot)
  const draft = row({ platform: 'x', status: 'approved', attachments: [shot] })
  expect(await handOff(draft)).toEqual({ copied: null, picture: true })
  expect(window.open).toHaveBeenCalledWith(
    expect.stringContaining('x.com/intent'),
    '_blank',
    'noopener',
  )
  const [[item]] = write.mock.calls[0] as unknown as [[{ items: Record<string, Promise<Blob>> }]]
  expect(await item.items['image/png']).toBeInstanceOf(Blob)
})

test('a picture added on another device can’t be copied, and X still opens', async () => {
  const draft = row({ platform: 'x', status: 'approved', attachments: [shot] })
  write.mockImplementationOnce(async (items: unknown) => {
    const [item] = items as [{ items: Record<string, Promise<Blob>> }]
    await item.items['image/png'] // the browser waits for the picture, which isn't here
  })
  expect(await handOff(draft)).toEqual({ copied: null, picture: false })
  expect(window.open).toHaveBeenCalled()
})

test('the files come back in the draft’s order, or not at all', async () => {
  const second = { ...shot, id: 'p2' }
  await here(second)
  await here(shot)
  expect((await blobsFor([shot, second]))?.length).toBe(2)
  expect(await blobsFor([shot, { ...shot, id: 'gone' }])).toBeNull()
})

test('Post to Telegram now sends the draft’s files with the request', async () => {
  await here(shot)
  vi.mocked(api).mockResolvedValue(row({ status: 'published' }))
  const { result } = renderHook(() => usePublishDraft(), {
    wrapper: ({ children }) => (
      <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
    ),
  })
  await result.current.mutateAsync({ id: 'd1', attachments: [shot] })
  const body = vi.mocked(api).mock.calls[0][1]?.body as FormData
  expect(body).toBeInstanceOf(FormData)
  expect((body.getAll('file')[0] as File).name).toBe('shot.png')

  await expect(
    result.current.mutateAsync({ id: 'd1', attachments: [{ ...shot, id: 'gone' }] }),
  ).rejects.toThrow(/on the device you added them on/)
})
