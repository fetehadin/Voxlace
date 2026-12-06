import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { api, json } from './client'
import type { Platform } from './types'

/** GET /me/week-plan (FR-54): a standing target per platform; posted counts this week. */
export type WeekPlan = {
  week_start: string
  platforms: Array<{ platform: Platform; target: number | null; posted: number }>
}

/** No real limit (owner, 6 Dec 2026); this only keeps a typo inside what the database holds. */
export const MAX_TARGET = 9999 // docs/API.md

export function useWeekPlan() {
  return useQuery({ queryKey: ['week-plan'], queryFn: () => api<WeekPlan>('/me/week-plan') })
}

export function useSaveWeekPlan() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (body: { platform: Platform; target: number | null }) =>
      api<WeekPlan>('/me/week-plan', json('PUT', body)),
    onSuccess: (plan) => client.setQueryData(['week-plan'], plan),
  })
}
