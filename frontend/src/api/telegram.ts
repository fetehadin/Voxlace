import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { blobsFor } from '../lib/attachments'
import { letGoOfFiles } from './drafts'
import { api, json } from './client'
import type { DraftDetail, DraftRow } from './types'

/** docs/API.md, Telegram bot (FR-36). */
export type TelegramStatus = {
  /** The bot is set up on this server. */
  enabled: boolean
  bot_username: string | null
  /** This account is paired with a Telegram account. */
  linked: boolean
  tg_username: string | null
  channel: { title: string; username: string | null; can_post: boolean } | null
  /** Telegram's channel picker with the bot's admin rights already ticked. */
  connect_url: string | null
}

const KEY = ['telegram']

/** While waiting for the user to finish in Telegram, check every few seconds. */
export function useTelegram(waiting = false, enabled = true) {
  return useQuery({
    queryKey: KEY,
    enabled,
    queryFn: () => api<TelegramStatus>('/telegram'),
    refetchInterval: waiting ? 3000 : false,
  })
}

/** POST /telegram/link: a one-time link that pairs this account with the user's Telegram. */
export const useTelegramLink = () =>
  useMutation({ mutationFn: () => api<{ url: string }>('/telegram/link', { method: 'POST' }) })

/**
 * POST /telegram/channel/check: connect by asking Telegram whether the bot is an admin of
 * this channel (and the user too), for when the "bot added" update never came.
 */
export function useCheckTelegramChannel() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (channel: string) =>
      api<TelegramStatus>('/telegram/channel/check', json('POST', { channel })),
    onSuccess: (status) => client.setQueryData(KEY, status),
  })
}

export function useDisconnectTelegram() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<null>('/telegram/channel', { method: 'DELETE' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: KEY }),
  })
}

const ELSEWHERE =
  'This post’s files are on the device you added them on. Post it from there, or take them off.'

/** POST /drafts/{id}/publish: "Post to Telegram now" (approved drafts only, rule 4). */
export function usePublishDraft() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, attachments = [] }: Pick<DraftRow, 'id' | 'attachments'>) => {
      if (!attachments.length) return api<DraftDetail>(`/drafts/${id}/publish`, { method: 'POST' })
      // The files are only in this browser (ADR 0003): they go along with this one request.
      const blobs = await blobsFor(attachments)
      if (!blobs) throw new Error(ELSEWHERE)
      const form = new FormData()
      blobs.forEach((b, i) => form.append('file', b, attachments[i].file_name))
      return api<DraftDetail>(`/drafts/${id}/publish`, { method: 'POST', body: form })
    },
    onSuccess: (draft) => {
      letGoOfFiles(draft)
      void client.invalidateQueries({ queryKey: ['threads'] })
      void client.invalidateQueries({ queryKey: ['drafts'] })
      void client.invalidateQueries({ queryKey: ['notifications'] })
      void client.invalidateQueries({ queryKey: ['week-plan'] })
    },
  })
}
