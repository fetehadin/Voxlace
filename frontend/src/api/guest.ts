import { useMutation, useQueryClient } from '@tanstack/react-query'
import { api, ApiError, json } from './client'
import type { Platform, Thread } from './types'

/**
 * Guest mode (FR-47; docs/API.md "Guest mode"): draft without logging in. The server keeps
 * nothing; each draft comes with a signed receipt that we keep in this browser, and that
 * POST /threads/claim turns into a saved chat once the guest logs in.
 */
export type GuestDraft = {
  platform: Platform
  text: string
  length: { count: number; limit: number; over: boolean }
  receipt: string
}

export type GuestDrafts = {
  drafts: GuestDraft[]
  failures: { platform: Platform; code: string; message: string }[]
}

export type GuestRevision = { draft: GuestDraft | null; question: string | null }

export type GuestWriteInput = { topic?: string; platforms: Platform[]; starter?: 'quote' | 'fact' }

/**
 * One request per platform, all at once (critique F4, 16 Dec 2026): the server writes a
 * request's platforms one after another, so three in one request took ~30 s and showed
 * nothing until the end. In parallel, `onPart` gets each platform's answer as it lands and
 * the whole wait is about one draft's. The free limit counts drafts, not requests, so this
 * costs a guest nothing extra. A platform whose request fails becomes a failure like the
 * server's own; only when every request fails does the whole write fail (with the first
 * error, so "You've used today's free guest drafts" still shows as itself).
 */
export async function writeEach(
  input: GuestWriteInput,
  onPart: (part: GuestDrafts) => void,
): Promise<GuestDrafts> {
  const errors: unknown[] = []
  const parts = await Promise.all(
    input.platforms.map(async (platform): Promise<GuestDrafts> => {
      let part: GuestDrafts
      try {
        part = await api<GuestDrafts>(
          '/guest/drafts',
          json('POST', { ...input, platforms: [platform] }),
        )
      } catch (error) {
        errors.push(error)
        const code = error instanceof ApiError ? error.code : 'network'
        const message = error instanceof Error ? error.message : 'Something went wrong.'
        part = { drafts: [], failures: [{ platform, code, message }] }
      }
      onPart(part)
      return part
    }),
  )
  if (errors.length === input.platforms.length) throw errors[0]
  return {
    drafts: parts.flatMap((p) => p.drafts),
    failures: parts.flatMap((p) => p.failures),
  }
}

export function useGuestWrite() {
  return useMutation({
    mutationFn: ({ input, onPart }: { input: GuestWriteInput; onPart: (p: GuestDrafts) => void }) =>
      writeEach(input, onPart),
  })
}

export function useGuestRevise() {
  return useMutation({
    mutationFn: (body: { receipt: string; instruction: string }) =>
      api<GuestRevision>('/guest/revise', json('POST', body)),
  })
}

/** After login: the guest's drafts become one chat in the account. */
export function useClaimGuest() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (receipts: string[]) => api<Thread>('/threads/claim', json('POST', { receipts })),
    onSuccess: (thread) => {
      client.setQueryData(['threads', 'one', thread.id], thread)
      void client.invalidateQueries({ queryKey: ['threads', 'list'] })
      void client.invalidateQueries({ queryKey: ['drafts'] })
    },
  })
}
