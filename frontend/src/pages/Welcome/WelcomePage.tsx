import { useState } from 'react'
import { ErrorNote } from '../../components/ErrorNote'
import { primary, secondary } from '../../lib/ui'
import { useNavigate } from 'react-router'
import { useMe } from '../../api/me'
import { useSaveProfile } from '../../api/profile'
import type { Platform } from '../../api/types'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { cn } from '../../lib/utils'
import {
  AUDIENCE_KINDS,
  type AudienceKind,
  MAIN_GOALS,
  type MainGoal,
  PROFESSION_LIST_ID,
  PROFESSION_SUGGESTIONS,
} from '../../lib/profession'
import { markWelcomed } from '../../lib/welcome'
import { AudienceChips } from '../Profile/AudienceChips'

const STEPS = ['Platforms', 'About you', 'Audience', 'Your posts'] as const

const input =
  'mt-1 block min-h-10 w-full rounded-control border border-edge bg-surface px-3 text-sm'

/**
 * First run (DESIGN.md §4.5, FR-33), after the invite and the privacy notice: pick platforms
 * → role and focus → who reads you (chips; no time zones: Voxlace works out where from your
 * posts, FR-16) → import an export or write a first draft. Four short steps; everything else
 * waits in Profile.
 */
export function WelcomePage() {
  const me = useMe().data
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [platforms, setPlatforms] = useState<Platform[]>([])
  const [role, setRole] = useState('')
  const [job, setJob] = useState('developer')
  const [audienceKind, setAudienceKind] = useState<AudienceKind>('')
  const [mainGoal, setMainGoal] = useState<MainGoal>('')
  const [focus, setFocus] = useState('')
  const [audiences, setAudiences] = useState<string[]>([])
  const profile = useSaveProfile()

  function finish(to: string, state?: unknown) {
    if (me) markWelcomed(me.id)
    navigate(to, { state })
  }

  return (
    <main className="mx-auto max-w-[560px] px-4 py-12 md:py-20">
      <p className="text-sm text-muted">
        Step {step + 1} of {STEPS.length} · {STEPS[step]}
      </p>
      <ol aria-hidden="true" className="mt-2 flex gap-1">
        {STEPS.map((s, i) => (
          <li key={s} className={cn('h-1 flex-1 rounded-full', i <= step ? 'bg-ink' : 'bg-line')} />
        ))}
      </ol>

      {step === 0 && (
        <section className="mt-8">
          <h1 className="text-2xl font-semibold tracking-tight">Where do you post?</h1>
          <p className="mt-2 text-muted">Pick one or more. You can add the others later.</p>
          <div role="group" aria-label="Platforms" className="mt-6 flex flex-wrap gap-2">
            {PLATFORMS.map((p) => {
              const on = platforms.includes(p)
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    setPlatforms(on ? platforms.filter((q) => q !== p) : [...platforms, p])
                  }
                  className={cn(
                    'min-h-11 rounded-full border px-5 text-sm',
                    on
                      ? 'border-primary bg-primary font-semibold text-on-primary'
                      : 'border-line text-muted hover:border-edge hover:text-ink',
                  )}
                >
                  {LABEL[p]}
                </button>
              )
            })}
          </div>
          <div className="mt-8 flex gap-3">
            <button
              type="button"
              className={primary}
              disabled={!platforms.length}
              onClick={() => setStep(1)}
            >
              Continue
            </button>
            <button
              type="button"
              className="text-sm text-muted underline"
              onClick={() => finish('/')}
            >
              Skip the setup
            </button>
          </div>
        </section>
      )}

      {step === 1 && (
        <form
          className="mt-8"
          onSubmit={(e) => {
            e.preventDefault()
            // Only what was typed, so an empty field never erases a saved focus.
            profile.mutate(
              {
                role: role.trim(),
                discipline: job.trim() || 'developer',
                audience_kind: audienceKind,
                main_goal: mainGoal,
                ...(focus.trim() && { focus: focus.trim() }),
              },
              { onSuccess: () => setStep(2) },
            )
          }}
        >
          <h1 className="text-2xl font-semibold tracking-tight">About you</h1>
          <p className="mt-2 text-muted">
            Drafts only say what you tell Voxlace. Two lines are enough.
          </p>
          <label className="mt-6 block text-sm">
            Your profession
            <input
              className={input}
              value={job}
              required
              list={PROFESSION_LIST_ID}
              placeholder="Developer, nurse, designer, teacher…"
              onChange={(e) => setJob(e.target.value)}
            />
          </label>
          <datalist id={PROFESSION_LIST_ID}>
            {PROFESSION_SUGGESTIONS.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              Writing mostly for
              <select
                className={input}
                value={audienceKind}
                onChange={(e) => setAudienceKind(e.target.value as AudienceKind)}
              >
                {AUDIENCE_KINDS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              Main goal
              <select
                className={input}
                value={mainGoal}
                onChange={(e) => setMainGoal(e.target.value as MainGoal)}
              >
                {MAIN_GOALS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="mt-4 block text-sm">
            What you do
            <input
              className={input}
              value={role}
              required
              placeholder="Head of science, founder, nurse manager…"
              onChange={(e) => setRole(e.target.value)}
            />
          </label>
          <label className="mt-4 block text-sm">
            What you're working on or getting better at
            <input
              className={input}
              value={focus}
              placeholder="A course, a clinic, an app, a book…"
              onChange={(e) => setFocus(e.target.value)}
            />
          </label>
          {profile.isError && <ErrorNote className="mt-4">{profile.error.message}</ErrorNote>}
          <div className="mt-8 flex gap-3">
            <button
              type="submit"
              className={primary}
              disabled={!role.trim() || !job.trim() || profile.isPending}
            >
              {profile.isPending ? 'Saving…' : 'Continue'}
            </button>
            <button type="button" className={secondary} onClick={() => setStep(0)}>
              Back
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form
          className="mt-8"
          onSubmit={(e) => {
            e.preventDefault()
            profile.mutate({ audiences }, { onSuccess: () => setStep(3) })
          }}
        >
          <h1 className="text-2xl font-semibold tracking-tight">Who reads you?</h1>
          <p className="mt-2 text-muted">
            Pick any. Voxlace times your posts for when they're around, and works out where they
            live from your posts. Skip it if it's everyone.
          </p>
          <AudienceChips id="welcome-audiences" value={audiences} onChange={setAudiences} />
          {profile.isError && <ErrorNote className="mt-4">{profile.error.message}</ErrorNote>}
          <div className="mt-8 flex gap-3">
            <button type="submit" className={primary} disabled={profile.isPending}>
              {profile.isPending ? 'Saving…' : audiences.length ? 'Continue' : 'Skip'}
            </button>
            <button type="button" className={secondary} onClick={() => setStep(1)}>
              Back
            </button>
          </div>
        </form>
      )}

      {step === 3 && (
        <section className="mt-8">
          <h1 className="text-2xl font-semibold tracking-tight">Teach it your voice</h1>
          <p className="mt-2 text-muted">
            Upload the export of your posts ({platforms.map((p) => LABEL[p]).join(', ')}). It takes
            a minute; the file is read once and deleted. Until then, drafts follow example posts for
            their shape, not your voice.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <button type="button" className={primary} onClick={() => finish('/import')}>
              Import my posts
            </button>
            <button
              type="button"
              className={secondary}
              onClick={() =>
                finish('/', {
                  text: focus.trim()
                    ? `A lesson from working on ${focus.trim()}: `
                    : 'Something I finished today: ',
                })
              }
            >
              Skip, write a first draft
            </button>
          </div>
        </section>
      )}
    </main>
  )
}
