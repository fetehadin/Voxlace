import { beforeEach, vi } from 'vitest'
import { attachWaiting } from '../api/attachments'
import type { Attachment } from '../api/types'
import { row } from '../test/drafts'
import { routeApi, sent } from '../test/fakeApi'
import {
  attachTo,
  files,
  fits,
  forget,
  forPlatform,
  holdForThread,
  keep,
  memoryStore,
  prepare,
  release,
  setStore,
  sweep,
  type StoredFile,
} from './attachments'

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

const MB = 1024 * 1024
const pic = { kind: 'picture' as const, bytes: MB }
const video = { kind: 'video' as const, bytes: 20 * MB }
const pdf = { kind: 'pdf' as const, bytes: MB }

function stored(id: string, over: Partial<StoredFile> = {}): StoredFile {
  const meta: Attachment = {
    id,
    kind: 'pdf',
    content_type: 'application/pdf',
    bytes: 4,
    file_name: `${id}.pdf`,
    sha256: 'ab'.repeat(32),
  }
  return { meta, blob: new Blob(['%PDF']), addedAt: Date.now(), drafts: [], ...over }
}

beforeEach(() => setStore(memoryStore()))

test('the same limits as the API: 4 pictures, or one video, or one PDF, never a mix', () => {
  expect(fits([], [pic, pic, pic, pic, pic]).ok).toHaveLength(4)
  expect(fits([], [pic, pic, pic, pic, pic]).problem).toBe('A post can have at most 4 pictures.')
  expect(fits([{ kind: 'picture' }], [video])).toEqual({
    ok: [],
    problem: 'Add pictures, one video or one PDF, not a mix.',
  })
  expect(fits([], [video, video]).problem).toBe('A post can have one video.')
  expect(fits([], [{ kind: 'video', bytes: 51 * MB }]).problem).toMatch(/at most 50 MB/)
  expect(fits([], [{ kind: null, bytes: 1 }]).problem).toMatch(/JPEG, PNG or WebP/)
  expect(fits([], [pdf]).ok).toEqual([pdf])
})

test('X never gets a PDF', () => {
  expect(forPlatform('x', [pdf])).toEqual([])
  expect(forPlatform('linkedin', [pdf])).toEqual([pdf])
})

test('a picked PDF gets a fingerprint and keeps its name', async () => {
  const f = await prepare(new File(['%PDF-1.7'], 'deck.pdf', { type: 'application/pdf' }))
  expect(f?.meta).toMatchObject({ kind: 'pdf', file_name: 'deck.pdf', bytes: 8 })
  expect(f?.meta.sha256).toMatch(/^[0-9a-f]{64}$/)
  expect(await prepare(new File(['GIF89a'], 'a.gif', { type: 'image/gif' }))).toBeNull()
})

test('a file shared by two drafts stays until the last one is posted', async () => {
  await keep(stored('f1'))
  await attachTo('x1', ['f1'])
  await attachTo('li1', ['f1'])
  await forget('x1')
  expect(await files().get('f1')).toBeDefined()
  await forget('li1')
  expect(await files().get('f1')).toBeUndefined()
})

test('old files and picks never sent are swept', async () => {
  const now = Date.now()
  await keep(stored('old', { addedAt: now - 31 * 864e5, drafts: ['d1'] }))
  await keep(stored('unsent', { addedAt: now - 2 * 864e5 }))
  await keep(stored('fresh', { addedAt: now - 3600e3 }))
  await keep(stored('used', { addedAt: now - 5 * 864e5, drafts: ['d1'] }))
  await sweep(now)
  expect((await files().all()).map((f) => f.meta.id).sort()).toEqual(['fresh', 'used'])
})

test('files picked for a new chat go on its new drafts, X without the PDF', async () => {
  routeApi({ 'PUT /drafts/:id/attachments': () => row() })
  await keep(stored('deck'))
  await holdForThread('t1', ['deck'])
  const x = row({ id: 'x1', platform: 'x' })
  const li = row({ id: 'li1', platform: 'linkedin' })

  expect(await attachWaiting('t1', [x, li], true)).toBe(true)
  expect(sent('PUT /drafts/li1/attachments')).toEqual([
    { attachments: [(await files().get('deck'))!.meta] },
  ])
  expect(sent('PUT /drafts/x1/attachments')).toEqual([])
  expect((await files().get('deck'))?.drafts).toEqual(['li1'])
  expect((await files().get('deck'))?.thread).toBeUndefined()
})

test('after a failed platform the files keep waiting for its retry', async () => {
  routeApi({ 'PUT /drafts/:id/attachments': () => row() })
  await keep(stored('deck'))
  await holdForThread('t1', ['deck'])
  await attachWaiting('t1', [row({ id: 'li1', platform: 'linkedin' })], false)
  expect((await files().get('deck'))?.thread).toBe('t1')
  await attachWaiting('t1', [row({ id: 'tg1' })], true)
  expect((await files().get('deck'))?.drafts).toEqual(['li1', 'tg1'])
  await release(['deck'])
  expect(await files().get('deck')).toBeDefined() // drafts still use it
})
