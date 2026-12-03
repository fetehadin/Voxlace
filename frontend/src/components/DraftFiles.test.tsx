import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, vi } from 'vitest'
import type { Attachment } from '../api/types'
import { files, keep, memoryStore, setStore } from '../lib/attachments'
import { usePickedFiles } from '../lib/usePickedFiles'
import { row } from '../test/drafts'
import { routeApi, sent } from '../test/fakeApi'
import { Composer } from './Composer'
import { DraftFiles } from './DraftFiles'

vi.mock('../api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../api/client')>()),
  api: vi.fn(),
}))

const deck: Attachment = {
  id: 'f1',
  kind: 'pdf',
  content_type: 'application/pdf',
  bytes: 4,
  file_name: 'roadmap.pdf',
  sha256: 'ab'.repeat(32),
}

function withQuery(ui: React.ReactNode) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <>{ui}</>
    </QueryClientProvider>
  )
}

beforeEach(() => {
  setStore(memoryStore())
  URL.createObjectURL = vi.fn(() => 'blob:local')
  URL.revokeObjectURL = vi.fn()
})

function Box() {
  const picked = usePickedFiles()
  return (
    <Composer
      label="What happened today?"
      value=""
      onChange={() => {}}
      onSubmit={() => {}}
      canSubmit={false}
      placeholder=""
      sendLabel="Send"
      attach={{
        onFiles: (f) => void picked.add(f),
        items: picked.picked,
        onRemove: picked.remove,
        note: picked.note,
      }}
    />
  )
}

test('a picked PDF shows in the box with the location warning, and ✕ removes it', async () => {
  render(<Box />)
  await userEvent.upload(
    screen.getByTestId('file-picker'),
    new File(['%PDF-1.7'], 'roadmap.pdf', { type: 'application/pdf' }),
  )
  expect(await screen.findByText('roadmap.pdf')).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent(/can hold your location/)
  expect(await files().all()).toHaveLength(1)

  await userEvent.click(screen.getByRole('button', { name: 'Remove roadmap.pdf' }))
  expect(screen.queryByText('roadmap.pdf')).not.toBeInTheDocument()
  await vi.waitFor(async () => expect(await files().all()).toHaveLength(0))
})

test('a file the platforms don’t take is refused with a reason', async () => {
  render(<Box />)
  fireEvent.change(screen.getByTestId('file-picker'), {
    target: { files: [new File(['GIF89a'], 'a.gif', { type: 'image/gif' })] },
  })
  expect(await screen.findByRole('status')).toHaveTextContent(/JPEG, PNG or WebP/)
  expect(screen.queryByRole('list', { name: 'Files' })).not.toBeInTheDocument()
})

test('dropping a file on the box adds it', async () => {
  render(<Box />)
  const file = new File(['%PDF-1.7'], 'drop.pdf', { type: 'application/pdf' })
  fireEvent.drop(screen.getByRole('textbox').closest('form')!, {
    dataTransfer: { files: [file], types: ['Files'] },
  })
  expect(await screen.findByText('drop.pdf')).toBeInTheDocument()
})

test('on another device the draft says where its file is', async () => {
  render(withQuery(<DraftFiles draft={row({ attachments: [deck] })} />))
  expect(await screen.findByText(/roadmap\.pdf · Added on another device/)).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /Download/ })).not.toBeInTheDocument()
})

test('on this device the PDF shows, and ✕ takes it off the draft', async () => {
  routeApi({ 'PUT /drafts/:id/attachments': () => row() })
  await keep({ meta: deck, blob: new Blob(['%PDF']), addedAt: Date.now(), drafts: ['d1'] })
  render(withQuery(<DraftFiles draft={row({ attachments: [deck] })} />))
  expect(await screen.findByRole('link', { name: /roadmap\.pdf/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Download roadmap.pdf' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: /^Copy/ })).not.toBeInTheDocument() // PDFs: no

  await userEvent.click(screen.getByRole('button', { name: 'Remove roadmap.pdf' }))
  await vi.waitFor(() => expect(sent('PUT /drafts/d1/attachments')).toEqual([{ attachments: [] }]))
  await vi.waitFor(async () => expect(await files().get('f1')).toBeUndefined())
})

test('a posted draft’s files can’t be removed', async () => {
  await keep({ meta: deck, blob: new Blob(['%PDF']), addedAt: Date.now(), drafts: ['d1'] })
  render(withQuery(<DraftFiles draft={row({ status: 'published', attachments: [deck] })} />))
  await screen.findByRole('link', { name: /roadmap\.pdf/ })
  expect(screen.queryByRole('button', { name: /Remove/ })).not.toBeInTheDocument()
})
