import type { Attachment, Platform } from '../api/types'

/**
 * Attachments on a draft (FR-58, ADR 0003). The files live here, in this browser's IndexedDB,
 * and never on our server: the API only keeps the list of what is attached (`Attachment`).
 *
 * A stored file remembers which drafts use it (one picture picked for three platforms is kept
 * once) and, before its drafts exist, which chat is waiting for it. It is deleted when its last
 * draft is Posted, discarded or deleted, and in any case 30 days after it was added.
 */

export type Kind = Attachment['kind']

export type StoredFile = {
  meta: Attachment
  blob: Blob
  addedAt: number
  /** The drafts that carry it. */
  drafts: string[]
  /** A chat whose drafts aren't written yet (picked in the new-chat box). */
  thread?: string
}

const MB = 1024 * 1024
export const TYPES: Record<Kind, string[]> = {
  picture: ['image/jpeg', 'image/png', 'image/webp'],
  video: ['video/mp4', 'video/quicktime'],
  pdf: ['application/pdf'],
}
export const MAX_BYTES: Record<Kind, number> = { picture: 10 * MB, video: 50 * MB, pdf: 50 * MB }
export const MAX_PICTURES = 4
const KEEP_DAYS = 30
const UNUSED_HOURS = 24 // picked but never sent: gone after a day
export const ACCEPT = Object.values(TYPES).flat().join(',')

export function kindOf(type: string): Kind | null {
  for (const [kind, types] of Object.entries(TYPES) as [Kind, string[]][])
    if (types.includes(type)) return kind
  return null
}

/**
 * Which of `incoming` can join `current` on one draft (the same rules as the API): up to 4
 * pictures, or one video, or one PDF, not a mix, each under its size cap. The rest come back
 * with one plain reason.
 */
export function fits<T extends { kind: Kind | null; bytes: number }>(
  current: { kind: Kind }[],
  incoming: T[],
): { ok: T[]; problem: string | null } {
  const ok: T[] = []
  let problem: string | null = null
  const all: { kind: Kind }[] = [...current]
  for (const f of incoming) {
    const kind = f.kind
    if (kind === null) {
      problem = 'Add a JPEG, PNG or WebP picture, an MP4 or MOV video, or a PDF.'
      continue
    }
    if (f.bytes > MAX_BYTES[kind]) {
      problem = `That file is too big: ${kind}s can be at most ${MAX_BYTES[kind] / MB} MB.`
      continue
    }
    if (all.some((a) => a.kind !== kind)) {
      problem = 'Add pictures, one video or one PDF, not a mix.'
      continue
    }
    const max = kind === 'picture' ? MAX_PICTURES : 1
    if (all.length >= max) {
      problem =
        kind === 'picture' ? 'A post can have at most 4 pictures.' : `A post can have one ${kind}.`
      continue
    }
    all.push({ kind })
    ok.push(f)
  }
  return { ok, problem }
}

/** What a platform takes from a list picked for several (X can't post PDFs). */
export function forPlatform<T extends { kind: Kind }>(platform: Platform, items: T[]): T[] {
  return platform === 'x' ? items.filter((a) => a.kind !== 'pdf') : items
}

async function sha256(blob: Blob): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Draws a picture again, so only its pixels survive: no GPS location or camera details. A
 * phone photo stays upright (createImageBitmap applies its rotation). Returns null when the
 * browser can't read it.
 */
async function redraw(file: File): Promise<Blob | null> {
  try {
    const bitmap = await createImageBitmap(file)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
    bitmap.close()
    return await new Promise((done) => canvas.toBlob(done, file.type, 0.92))
  } catch {
    return null
  }
}

/** Ready a picked file to keep: cleaned if it's a picture, fingerprinted, with a new id. */
export async function prepare(file: File): Promise<StoredFile | null> {
  const kind = kindOf(file.type)
  if (!kind) return null
  const blob = kind === 'picture' ? await redraw(file) : file
  if (!blob) return null
  return {
    meta: {
      id: crypto.randomUUID(),
      kind,
      content_type: file.type,
      bytes: blob.size,
      file_name: file.name.slice(0, 255) || kind,
      sha256: await sha256(blob),
    },
    blob,
    addedAt: Date.now(),
    drafts: [],
  }
}

// ---- Storage: IndexedDB, or memory where there is none (tests, some private windows) ----

export type Store = {
  get(id: string): Promise<StoredFile | undefined>
  put(f: StoredFile): Promise<void>
  remove(id: string): Promise<void>
  all(): Promise<StoredFile[]>
}

export function memoryStore(): Store {
  const files = new Map<string, StoredFile>()
  return {
    get: async (id) => files.get(id),
    put: async (f) => void files.set(f.meta.id, f),
    remove: async (id) => void files.delete(id),
    all: async () => [...files.values()],
  }
}

function idbStore(): Store {
  const opened = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('voxlace-attachments', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('files', { keyPath: 'meta.id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
    const db = await opened
    return new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction('files', mode).objectStore('files'))
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => reject(req.error)
    })
  }
  return {
    get: (id) => run('readonly', (s) => s.get(id) as IDBRequest<StoredFile | undefined>),
    put: async (f) => void (await run('readwrite', (s) => s.put(f))),
    remove: async (id) => void (await run('readwrite', (s) => s.delete(id))),
    all: () => run('readonly', (s) => s.getAll() as IDBRequest<StoredFile[]>),
  }
}

let store: Store | null = null

export function files(): Store {
  store ??= typeof indexedDB === 'undefined' ? memoryStore() : idbStore()
  return store
}

/** Tests swap in a fresh store. */
export function setStore(s: Store) {
  store = s
}

/** Ask the browser not to clear our files when the disk runs low. Fine if it says no. */
export function keepStorage() {
  void navigator.storage?.persist?.().catch(() => false)
}

// ---- Who uses a file ----

export async function keep(f: StoredFile) {
  await files().put(f)
}

export async function drop(id: string) {
  await files().remove(id)
}

/** The new-chat box hands its files to the chat it just made. */
export async function holdForThread(threadId: string, ids: string[]) {
  for (const id of ids) {
    const f = await files().get(id)
    if (f) await files().put({ ...f, thread: threadId })
  }
}

export async function waitingFor(threadId: string): Promise<StoredFile[]> {
  const all = await files().all()
  return all.filter((f) => f.thread === threadId).sort((a, b) => a.addedAt - b.addedAt)
}

export async function attachTo(draftId: string, ids: string[]) {
  for (const id of ids) {
    const f = await files().get(id)
    if (f && !f.drafts.includes(draftId))
      await files().put({ ...f, drafts: [...f.drafts, draftId] })
  }
}

/** A draft was Posted, discarded or deleted, or a file was taken off it. */
export async function forget(draftId: string, ids?: string[]) {
  for (const f of await files().all()) {
    if (!f.drafts.includes(draftId) || (ids && !ids.includes(f.meta.id))) continue
    const drafts = f.drafts.filter((d) => d !== draftId)
    if (drafts.length || f.thread) await files().put({ ...f, drafts })
    else await files().remove(f.meta.id)
  }
}

/** On start: files older than 30 days, and picks never sent after a day, are deleted. */
export async function sweep(now = Date.now()) {
  for (const f of await files().all()) {
    const age = now - f.addedAt
    const unused = !f.drafts.length && !f.thread
    if (age > KEEP_DAYS * 864e5 || (unused && age > UNUSED_HOURS * 36e5))
      await files().remove(f.meta.id)
  }
}

/** Files no longer waiting for a chat: kept only if a draft uses them. */
export async function release(ids: string[]) {
  for (const id of ids) {
    const f = await files().get(id)
    if (!f) continue
    if (f.drafts.length) await files().put({ ...f, thread: undefined })
    else await files().remove(id)
  }
}

// ---- Handing files over (FR-58): copy, download, Post to Telegram now ----

/** The draft's files from this browser, in order, or null if any isn't on this device. */
export async function blobsFor(list: Attachment[]): Promise<Blob[] | null> {
  const found = await Promise.all(list.map((a) => files().get(a.id)))
  return found.every(Boolean) ? found.map((f) => f!.blob) : null
}

/** Browsers paste pictures from the clipboard as PNG only, so others are drawn again as PNG. */
async function asPng(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/png') return blob
  const bitmap = await createImageBitmap(blob)
  const canvas = document.createElement('canvas')
  canvas.width = bitmap.width
  canvas.height = bitmap.height
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0)
  bitmap.close()
  const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'))
  if (!png) throw new Error('not drawable')
  return png
}

/**
 * Put a picture on the clipboard. Call it straight from the click, before anything else is
 * awaited: the clipboard only listens during the click, so the picture goes in as a promise.
 */
export async function copyPicture(id: string): Promise<boolean> {
  try {
    const png = files()
      .get(id)
      .then((f) => {
        if (!f) throw new Error('not on this device')
        return asPng(f.blob)
      })
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
    return true
  } catch {
    return false
  }
}

/** Save a file to the computer under its own name. */
export async function downloadFile(a: Attachment): Promise<boolean> {
  const f = await files().get(a.id)
  if (!f) return false
  const url = URL.createObjectURL(f.blob)
  const link = document.createElement('a')
  link.href = url
  link.download = a.file_name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}
