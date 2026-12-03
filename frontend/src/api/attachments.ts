import { useMutation, useQueryClient } from '@tanstack/react-query'
import { attachTo, forPlatform, forget, release, waitingFor } from '../lib/attachments'
import { api, json } from './client'
import type { Attachment, DraftDetail, DraftRow } from './types'

/** PUT /drafts/{id}/attachments: a draft's whole list, in order (FR-58). */
export function putAttachments(draftId: string, attachments: Attachment[]) {
  return api<DraftDetail>(`/drafts/${draftId}/attachments`, json('PUT', { attachments }))
}

/**
 * Change one draft's files: add some (already kept in this browser) or take some off. The list
 * goes to the API first; only then does this browser change which drafts use the files.
 */
export function useDraftAttachments() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({
      draft,
      add = [],
      remove = [],
    }: {
      draft: DraftRow
      add?: Attachment[]
      remove?: string[]
    }) => {
      const list = [...(draft.attachments ?? []).filter((a) => !remove.includes(a.id)), ...add]
      const saved = await putAttachments(draft.id, list)
      await attachTo(
        draft.id,
        add.map((a) => a.id),
      )
      if (remove.length) await forget(draft.id, remove)
      return saved
    },
    onSuccess: (draft) => {
      client.setQueryData(['drafts', 'one', draft.id], draft)
      void client.invalidateQueries({ queryKey: ['drafts', 'list'] })
      void client.invalidateQueries({ queryKey: ['threads'] })
    },
  })
}

/**
 * Files picked in the new-chat box wait under the chat's id. When its drafts arrive, each new
 * draft gets the ones its platform takes. They stop waiting once every platform asked for has a
 * draft (`done`), so a platform written again after a failure still gets them. Returns whether
 * anything was attached.
 */
export async function attachWaiting(
  threadId: string,
  drafts: DraftRow[],
  done: boolean,
): Promise<boolean> {
  const waiting = await waitingFor(threadId)
  if (!waiting.length) return false
  for (const d of drafts) {
    const take = forPlatform(
      d.platform,
      waiting.map((f) => f.meta),
    )
    if (!take.length) continue
    await putAttachments(d.id, take)
    await attachTo(
      d.id,
      take.map((a) => a.id),
    )
  }
  // Whatever no draft took (a PDF picked only for X) is deleted then.
  if (done) await release(waiting.map((f) => f.meta.id))
  return drafts.length > 0
}
