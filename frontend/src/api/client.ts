import { accessToken } from '../lib/auth'

/** Every backend error has the shape {"error": {"code", "message"}} (docs/API.md). */
export class ApiError extends Error {
  readonly code: string
  readonly status: number

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

const BASE = '/api/v1'

// VITE_USE_MOCKS=true npm run dev: build screens against docs/API.md without the backend.
// Loaded only then: the build drops the mocks (about 40 KB) from what every visitor downloads.
const send: typeof fetch =
  import.meta.env.VITE_USE_MOCKS === 'true'
    ? async (...a) => (await import('./mocks/handlers')).mockFetch(...a)
    : (...a) => fetch(...a)

const NETWORK = "Can't reach the server. Check your connection."

/**
 * `onEvent`: for a route that can stream (`Accept: text/event-stream`), each event before the
 * last is passed here as it arrives; the last one, `{"done": true, ...}`, is what's returned.
 * A plain JSON answer (an error, a question, the mocks) works exactly as without it.
 */
export async function api<T>(
  path: string,
  init?: RequestInit,
  onEvent?: (event: unknown) => void,
): Promise<T> {
  let res: Response
  try {
    const token = await accessToken()
    const headers = new Headers(init?.headers)
    if (token) headers.set('Authorization', `Bearer ${token}`)
    res = await send(BASE + path, { ...init, headers })
  } catch {
    throw new ApiError(0, 'network_error', NETWORK)
  }
  if (res.ok && res.body && res.headers.get('Content-Type')?.startsWith('text/event-stream'))
    return readEvents<T>(res.body, onEvent)
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const err = (body as { error?: { code?: string; message?: string } } | null)?.error
    throw new ApiError(
      res.status,
      err?.code ?? 'unknown_error',
      err?.message ?? plainError(res.status),
    )
  }
  return body as T
}

/** Retrying can't help: a limit for today, a feature that's off, or something in the request. */
const FINAL = new Set(['daily_limit', 'guest_limit', 'guest_off', 'contact_unavailable'])

/**
 * Worth trying again as it is: the AI was busy (`ai_unavailable`, `busy_already`), the
 * connection dropped, or the server failed. Not a limit, and not a problem with what was sent.
 */
export function canRetry(error: unknown): boolean {
  if (!(error instanceof ApiError) || FINAL.has(error.code)) return false
  return (
    error.status === 0 ||
    error.status >= 500 ||
    error.code === 'ai_unavailable' ||
    error.code === 'busy_already'
  )
}

/** `run` when `error` is worth retrying, else nothing: for ErrorNote's `onRetry`. */
export const retryIf = (error: unknown, run: () => void) => (canRetry(error) ? run : undefined)

type StreamEvent = { done?: boolean; error?: { code?: string; message?: string } }

/** Server-sent events (`data: {json}` blocks): hand each to `onEvent`, return the last. */
async function readEvents<T>(
  body: ReadableStream<Uint8Array>,
  onEvent?: (event: unknown) => void,
): Promise<T> {
  const reader = body.getReader()
  const text = new TextDecoder()
  let buffer = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += text.decode(value, { stream: true })
      let end: number
      while ((end = buffer.indexOf('\n\n')) >= 0) {
        const block = buffer.slice(0, end)
        buffer = buffer.slice(end + 2)
        const data = block
          .split('\n')
          .filter((line) => line.startsWith('data: '))
          .map((line) => line.slice(6))
          .join('\n')
        if (!data) continue // a comment, like the ": writing" that opens the stream
        const event = JSON.parse(data) as StreamEvent
        if (event.error)
          throw new ApiError(
            500,
            event.error.code ?? 'unknown_error',
            event.error.message ?? plainError(500),
          )
        if (event.done) return event as T
        onEvent?.(event)
      }
    }
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError(0, 'network_error', NETWORK)
  } finally {
    reader.releaseLock()
  }
  // The connection closed before the end: the server keeps writing, and the cards are there
  // when the chat is opened again.
  throw new ApiError(0, 'network_error', NETWORK)
}

/** No message from the server: say what happened in plain words, never a status code. */
export function plainError(status: number): string {
  if (status === 401 || status === 403) return 'Your session ended. Log in again to go on.'
  if (status === 404) return "That isn't here any more. Go back and try again."
  if (status === 429) return 'Too many tries at once. Wait a minute, then try again.'
  if (status >= 500)
    return 'Voxlace had a problem on its side. Your text is kept; try again in a minute.'
  return "That didn't work. Try again."
}

/** A JSON request body: `api(path, json('POST', {...}))`. */
export const json = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
