import { afterEach, vi } from 'vitest'
import { accessToken } from '../lib/auth'
import { api, ApiError, plainError } from './client'

vi.mock('../lib/auth', () => ({ accessToken: vi.fn().mockResolvedValue(null), supabase: null }))

function answer(status: number, body: unknown) {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status })))
}

afterEach(() => vi.unstubAllGlobals())

test('returns the JSON body and calls /api/v1', async () => {
  answer(200, { api: 'ok' })
  await expect(api('/health')).resolves.toEqual({ api: 'ok' })
  expect(vi.mocked(fetch).mock.calls[0][0]).toBe('/api/v1/health')
})

test("turns the API's error shape into an ApiError", async () => {
  answer(404, { error: { code: 'not_found', message: 'Not found.' } })
  await expect(api('/x')).rejects.toMatchObject({
    status: 404,
    code: 'not_found',
    message: 'Not found.',
  })
})

test('explains a network failure in plain words', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
  const err = await api('/health').catch((e: unknown) => e)
  expect(err).toBeInstanceOf(ApiError)
  expect((err as ApiError).message).toMatch("Can't reach the server")
})

test('sends the login token as Bearer when logged in', async () => {
  vi.mocked(accessToken).mockResolvedValueOnce('tok-123')
  answer(200, {})
  await api('/me')
  const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit
  expect(new Headers(init.headers).get('Authorization')).toBe('Bearer tok-123')
})

test('sends no Authorization header when logged out', async () => {
  answer(200, {})
  await api('/me')
  const init = vi.mocked(fetch).mock.calls[0][1] as RequestInit
  expect(new Headers(init.headers).has('Authorization')).toBe(false)
})

test('an error with no message is said in plain words, never as a status code', async () => {
  answer(503, null)
  const err = await api('/x').catch((e: unknown) => e)
  expect((err as ApiError).message).toBe(plainError(503))
  for (const status of [400, 401, 404, 429, 500, 503]) {
    expect(plainError(status)).not.toMatch(/\d{3}/)
  }
})

test('Try again is offered when it can work, never for a limit or a bad request', async () => {
  const { canRetry } = await import('./client')
  const e = (status: number, code: string) => new ApiError(status, code, '')
  expect(canRetry(e(503, 'ai_unavailable'))).toBe(true)
  expect(canRetry(e(429, 'busy_already'))).toBe(true)
  expect(canRetry(e(0, 'network_error'))).toBe(true)
  expect(canRetry(e(500, 'internal_error'))).toBe(true)
  expect(canRetry(e(429, 'daily_limit'))).toBe(false)
  expect(canRetry(e(429, 'guest_limit'))).toBe(false)
  expect(canRetry(e(503, 'guest_off'))).toBe(false)
  expect(canRetry(e(422, 'topic_too_long'))).toBe(false)
  expect(canRetry(new Error('a bug'))).toBe(false)
})

/** A text/event-stream answer that arrives in the given pieces, cut anywhere. */
function stream(...pieces: string[]) {
  const bytes = new TextEncoder()
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of pieces) c.enqueue(bytes.encode(p))
      c.close()
    },
  })
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        new Response(body, { status: 201, headers: { 'Content-Type': 'text/event-stream' } }),
      ),
  )
}

test('a stream hands over each event as it arrives and returns the last', async () => {
  stream(': writing\n\n', 'data: {"platform":"linkedin"}\n\n', 'data: {"done":true,"n":2}\n\n')
  const seen: unknown[] = []
  await expect(api('/threads/t/generate', {}, (e) => seen.push(e))).resolves.toEqual({
    done: true,
    n: 2,
  })
  expect(seen).toEqual([{ platform: 'linkedin' }])
})

test('an event cut across pieces is read whole', async () => {
  stream('data: {"plat', 'form":"x"}\n', '\ndata: {"done"', ':true}\n\n')
  const seen: unknown[] = []
  await expect(api('/s', {}, (e) => seen.push(e))).resolves.toEqual({ done: true })
  expect(seen).toEqual([{ platform: 'x' }])
})

test('an error in the stream is an ApiError with its message', async () => {
  stream(
    'data: {"platform":"x"}\n\n',
    'data: {"error":{"code":"internal_error","message":"Oops."}}\n\n',
  )
  await expect(api('/s')).rejects.toMatchObject({ code: 'internal_error', message: 'Oops.' })
})

test('a stream that stops before the end says the connection dropped', async () => {
  stream('data: {"platform":"x"}\n\n')
  await expect(api('/s')).rejects.toMatchObject({ code: 'network_error' })
})
