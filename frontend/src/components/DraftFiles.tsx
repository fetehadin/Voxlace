import { useEffect, useState } from 'react'
import { useDraftAttachments } from '../api/attachments'
import type { Attachment, DraftRow } from '../api/types'
import { copyPicture, downloadFile, files } from '../lib/attachments'
import { cn } from '../lib/utils'
import { Icon } from './Icon'

/** Each file's address in this browser; null = not on this device, missing = still looking. */
function useLocalUrls(list: Attachment[]): Map<string, string | null> {
  const key = list.map((a) => a.id).join()
  const [urls, setUrls] = useState(new Map<string, string | null>())
  useEffect(() => {
    let live = true
    const made: string[] = []
    void Promise.all(
      list.map(async (a) => {
        const f = await files()
          .get(a.id)
          .catch(() => undefined)
        const url = f ? URL.createObjectURL(f.blob) : null
        if (url) made.push(url)
        return [a.id, url] as const
      }),
    ).then((pairs) => {
      if (live) setUrls(new Map(pairs))
    })
    return () => {
      live = false
      made.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [key]) // eslint-disable-line react-hooks/exhaustive-deps
  return urls
}

/**
 * A draft's files, shown as the platform shows them (FR-58, DESIGN.md §4.1): pictures in a
 * grid like X's, a video as its first frame, a PDF as its name. The files live only in the
 * browser that added them; elsewhere the card says so.
 */
export function DraftFiles({ draft }: { draft: DraftRow }) {
  const list = draft.attachments ?? []
  const urls = useLocalUrls(list)
  const change = useDraftAttachments()
  const [note, setNote] = useState('')
  const editable = draft.status === 'draft' || draft.status === 'approved'
  if (!list.length) return null

  const remove = (a: Attachment) =>
    editable ? () => change.mutate({ draft, remove: [a.id] }) : undefined
  const pictures = list.filter((a) => a.kind === 'picture')
  const elsewhere = urls.size > 0 && list.every((a) => urls.get(a.id) === null)

  return (
    <div className="mt-3">
      {elsewhere ? (
        <p className="flex items-center gap-2 rounded-control bg-sunken px-3 py-2 text-sm text-muted">
          <Icon name="paperclip" className="size-4" />
          {list.length === 1 ? list[0].file_name : `${list.length} files`} · Added on another device
        </p>
      ) : pictures.length ? (
        <ul
          aria-label="Pictures"
          className={cn(
            'grid aspect-video gap-0.5 overflow-hidden rounded-panel border border-line',
            pictures.length > 1 && 'grid-cols-2',
            pictures.length > 2 && 'grid-rows-2',
          )}
        >
          {pictures.map((a, i) => (
            <Tile
              key={a.id}
              file={a}
              onRemove={remove(a)}
              here={Boolean(urls.get(a.id))}
              onNote={setNote}
              className={cn(pictures.length === 3 && i === 0 && 'row-span-2')}
            >
              <Shown file={a} url={urls.get(a.id)} />
            </Tile>
          ))}
        </ul>
      ) : (
        <ul aria-label="Files">
          {list.map((a) => (
            <Tile
              key={a.id}
              file={a}
              onRemove={remove(a)}
              here={Boolean(urls.get(a.id))}
              onNote={setNote}
              className={cn(
                a.kind === 'video' && 'overflow-hidden rounded-panel border border-line',
              )}
            >
              <Shown file={a} url={urls.get(a.id)} />
            </Tile>
          ))}
        </ul>
      )}
      {change.error && <p className="mt-1 text-xs text-danger">{change.error.message}</p>}
      {note && (
        <p role="status" className="mt-1 text-xs text-muted">
          {note}
        </p>
      )}
    </div>
  )
}

const overlay =
  'grid size-8 place-items-center rounded-full bg-ink/70 text-paper hover:bg-ink focus-visible:bg-ink'

function Tile({
  file,
  here,
  onRemove,
  onNote,
  className,
  children,
}: {
  file: Attachment
  /** The file is in this browser, so it can be copied and downloaded. */
  here: boolean
  onRemove?: () => void
  onNote: (note: string) => void
  className?: string
  children: React.ReactNode
}) {
  return (
    <li className={cn('relative min-h-0', className)}>
      {children}
      {here && (
        <span
          className={cn(
            'absolute top-2 flex gap-1',
            file.kind === 'pdf' ? (onRemove ? 'right-12' : 'right-2') : 'left-2',
          )}
        >
          {file.kind === 'picture' && (
            <button
              type="button"
              aria-label={`Copy ${file.file_name}`}
              className={overlay}
              onClick={async () =>
                onNote(
                  (await copyPicture(file.id))
                    ? 'Picture copied. Paste it into your post.'
                    : 'Couldn’t copy the picture. Download it instead.',
                )
              }
            >
              <Icon name="copy" className="size-4" />
            </button>
          )}
          <button
            type="button"
            aria-label={`Download ${file.file_name}`}
            className={overlay}
            onClick={async () => {
              if (!(await downloadFile(file))) onNote('This file isn’t on this device.')
            }}
          >
            <Icon name="download" className="size-4" />
          </button>
        </span>
      )}
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${file.file_name}`}
          className={cn('absolute top-2 right-2', overlay)}
        >
          <Icon name="x" className="size-4" />
        </button>
      )}
    </li>
  )
}

function Shown({ file, url }: { file: Attachment; url: string | null | undefined }) {
  if (url === undefined) return <div className="size-full min-h-24 bg-sunken" />
  if (url === null)
    return (
      <div className="grid size-full min-h-24 place-items-center bg-sunken p-3 text-center text-xs text-muted">
        {file.file_name} · Added on another device
      </div>
    )
  if (file.kind === 'picture')
    return <img src={url} alt={file.file_name} className="size-full object-cover" />
  if (file.kind === 'video')
    // The first frame, like the platform's post; controls play it here.
    return (
      <video
        src={url}
        controls
        muted
        preload="metadata"
        aria-label={file.file_name}
        className="max-h-96 w-full bg-ink"
      />
    )
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-3 rounded-panel border border-line px-3 py-3 pr-12 text-sm hover:bg-sunken"
    >
      <span className="grid size-10 flex-none place-items-center rounded-control bg-sunken text-muted">
        <Icon name="file" className="size-5" />
      </span>
      <span className="min-w-0 truncate">{file.file_name}</span>
      <span className="ml-auto flex-none text-xs text-muted">PDF</span>
    </a>
  )
}
