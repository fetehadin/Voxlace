import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { AudienceKind, MainGoal } from '../lib/profession'
import { api } from './client'

/** One of the user's projects; only the name is required (FR-17, FR-40). */
export type Project = {
  name: string
  line: string
  link: string
  status: '' | 'idea' | 'building' | 'live' | 'paused' | 'done'
}

/** GET /profile (docs/API.md, Phase 3): everything the user told Voxlace. */
export type Profile = {
  role: string
  stack: string
  current_projects: string
  focus: string
  goal: string
  topics: string
  audience: string
  avoid_list: string
  voice_words: string
  links: string
  /** Their profession (FR-17): drafts use this field's words, never another's (FR-41). */
  discipline: string
  audience_kind: AudienceKind
  main_goal: MainGoal
  /** FR-16: who reads them, chips like "developers" or their own words. */
  audiences: string[]
  usual_hours: string
  language: string
  excluded_hashtags: string[]
  summary_card: string
  summary_updated_at: string | null
  /** The hours they can post, on their own clock ("08:00:00"); may cross midnight. */
  post_window_start: string
  post_window_end: string
  seniority: string
  facts: string
  emoji_habit: string
  hashtag_habit: string
  portfolio_url: string
  projects: Project[]
  /** FR-61: the 4 built-in idea starters under the box, and up to 2 of their own. */
  idea_starters: string[]
  custom_starters: string[]
  /** Save edit fixes spelling, grammar and spacing in the person's words (6 Dec 2026). */
  fix_after_edit?: boolean
}

export type ProfileChange = Partial<Omit<Profile, 'summary_updated_at'>>

export function useProfile(enabled = true) {
  return useQuery({ queryKey: ['profile'], queryFn: () => api<Profile>('/profile'), enabled })
}

function useProfileMutation<I>(fn: (input: I) => Promise<Profile>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: (profile) => {
      client.setQueryData(['profile'], profile)
      // Who reads you and the hours you can post both move the best hours (FR-16).
      void client.invalidateQueries({ queryKey: ['best-hours'] })
    },
  })
}

/** PUT /profile: send only the fields that change. */
export const useSaveProfile = () =>
  useProfileMutation((change: ProfileChange) =>
    api<Profile>('/profile', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(change),
    }),
  )

/** POST /profile/summary's answer: the profile, plus any names the card has that the
 * answers don't (FR-19). The user checks those before saving. */
export type SummaryResult = Profile & { unknown_names: string[] }

/** POST /profile/summary: the AI writes the card from the answers; the user can edit it. */
export function useWriteSummary() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (_: void) => api<SummaryResult>('/profile/summary', { method: 'POST' }),
    onSuccess: ({ unknown_names: _names, ...profile }) => client.setQueryData(['profile'], profile),
  })
}

/** A card older than this gets a nudge to rewrite it (FR-19). */
export const CARD_STALE_DAYS = 60

/** True when the card was written more than 60 days before `now`. */
export function cardIsStale(updatedAt: string | null, now = new Date()): boolean {
  if (!updatedAt) return false
  return now.getTime() - new Date(updatedAt).getTime() > CARD_STALE_DAYS * 86_400_000
}
