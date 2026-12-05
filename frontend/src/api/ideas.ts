import { useQuery } from '@tanstack/react-query'
import { api, json } from './client'
import { useThreadMutation } from './threads'
import type { Platform, Thread } from './types'

/**
 * Idea starters (FR-61, ADR 0004; docs/API.md "Idea starters"): one tap, one post from
 * general knowledge with the writer's take. `key` is a built-in ("quote") or one of their own
 * ("custom:0").
 */
export type Starter = { key: string; label: string }
export type Starters = { chips: Starter[]; options: Starter[] }

export function useStarters(enabled = true) {
  return useQuery({
    queryKey: ['ideas', 'starters'],
    queryFn: () => api<Starters>('/ideas/starters'),
    enabled,
  })
}

/** POST /ideas: a new chat with one idea draft per platform. */
export const useWriteIdea = () =>
  useThreadMutation((input: { starter: string; platforms: Platform[] }) =>
    api<Thread>('/ideas', json('POST', input)),
  )
