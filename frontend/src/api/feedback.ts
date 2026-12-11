import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, json } from './client'

/** FR-64, docs/API.md "Feedback": tell the team something, and see their reply. */
export type FeedbackKind = 'bug' | 'idea' | 'praise' | 'other'
export type FeedbackStatus = 'new' | 'in_progress' | 'resolved' | 'archived'

export type Feedback = {
  id: string
  kind: FeedbackKind
  message: string
  page: string | null
  status: FeedbackStatus
  reply: string | null
  replied_at: string | null
  reply_seen_at: string | null
  created_at: string
}

export const useMyFeedback = (enabled = true) =>
  useQuery({
    queryKey: ['feedback'],
    queryFn: () => api<{ items: Feedback[]; unseen_replies: number }>('/feedback'),
    enabled,
  })

export function useSendFeedback() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (b: { kind: FeedbackKind; message: string; page: string }) =>
      api<Feedback>('/feedback', json('POST', b)),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['feedback'] }),
  })
}

export function useMarkRepliesSeen() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => api<null>('/feedback/seen', { method: 'POST' }),
    onSuccess: () => void client.invalidateQueries({ queryKey: ['feedback'] }),
  })
}
