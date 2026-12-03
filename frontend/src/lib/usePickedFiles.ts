import { useEffect, useRef, useState } from 'react'
import type { Attachment } from '../api/types'
import {
  drop,
  fits,
  keep,
  keepStorage,
  kindOf,
  MAX_BYTES,
  prepare,
  type StoredFile,
} from './attachments'

export type Picked = { meta: Attachment; url: string | null }

const WARNING = 'Videos and PDFs can hold your location. Check before posting.'

/**
 * Files picked in a message box (FR-58): checked, cleaned and kept in this browser at once,
 * so they survive the move from the new-chat box to its chat. `current` is what the target
 * draft already carries, so the limits count it too.
 */
export function usePickedFiles(current: Attachment[] = []) {
  const [picked, setPicked] = useState<Picked[]>([])
  const [note, setNote] = useState<string | null>(null)
  const urls = useRef<string[]>([])

  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  async function add(list: File[]): Promise<StoredFile[]> {
    const incoming = list.map((file) => ({ file, kind: kindOf(file.type), bytes: file.size }))
    const { ok, problem } = fits([...current, ...picked.map((p) => p.meta)], incoming)
    let unreadable = false
    const kept: StoredFile[] = []
    for (const { file } of ok) {
      const f = await prepare(file)
      if (!f || f.meta.bytes > MAX_BYTES[f.meta.kind]) {
        unreadable = true // can't be read, or grew past the cap when cleaned
        continue
      }
      await keep(f)
      kept.push(f)
    }
    if (kept.length) keepStorage()
    const added = kept.map((f) => {
      const url = f.meta.kind === 'picture' ? URL.createObjectURL(f.blob) : null
      if (url) urls.current.push(url)
      return { meta: f.meta, url }
    })
    setPicked((p) => [...p, ...added])
    const risky = kept.some((f) => f.meta.kind !== 'picture')
    setNote(
      problem ??
        (unreadable ? 'That file couldn’t be added. Try another one.' : null) ??
        (risky ? WARNING : null),
    )
    return kept
  }

  /** Taken off before it was sent: nothing else uses it yet. */
  function remove(id: string) {
    void drop(id)
    setPicked((p) => p.filter((x) => x.meta.id !== id))
    setNote(null)
  }

  /** Handed on (to a chat or a draft): the box forgets them, the browser keeps them. */
  function clear() {
    setPicked([])
  }

  return { picked, note, add, remove, clear, setNote }
}
