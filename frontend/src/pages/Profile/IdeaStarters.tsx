import { useState } from 'react'
import { useStarters } from '../../api/ideas'
import { useProfile, useSaveProfile } from '../../api/profile'
import { ErrorNote } from '../../components/ErrorNote'
import { chip, chipOn, field, secondary } from '../../lib/ui'
import { cn } from '../../lib/utils'

const PICK = 4
const OWN = 2

/**
 * Profile → Voice & posts → Idea starters (FR-61): which 4 ideas sit under the new-chat box,
 * and up to 2 of your own. One tap on a starter writes a post from general knowledge with your
 * take, for you to edit and check.
 */
export function IdeaStarters() {
  const profile = useProfile().data
  const options = useStarters().data?.options ?? []
  if (!profile?.idea_starters || !options.length) return null
  return (
    <StartersForm key={profile.idea_starters.join() + (profile.custom_starters ?? []).join()} />
  )
}

function StartersForm() {
  const profile = useProfile().data!
  const options = useStarters().data?.options ?? []
  const save = useSaveProfile()
  const saved = profile.custom_starters ?? []
  const [picked, setPicked] = useState<string[]>(profile.idea_starters)
  const [own, setOwn] = useState<string[]>([...saved, ...Array(OWN).fill('')].slice(0, OWN))
  const changed =
    picked.join() !== profile.idea_starters.join() ||
    own
      .map((o) => o.trim())
      .filter(Boolean)
      .join('|') !== saved.join('|')

  function toggle(key: string) {
    setPicked((now) =>
      now.includes(key) ? now.filter((k) => k !== key) : now.length < PICK ? [...now, key] : now,
    )
  }

  return (
    <section id="idea-starters" aria-labelledby="idea-starters-title" className="mt-10 scroll-mt-6">
      <h2 id="idea-starters-title" className="font-semibold">
        Idea starters
      </h2>
      <p className="mt-1 text-sm text-muted">
        One tap under the message box writes a post from general knowledge with your take. Pick up
        to {PICK}, and add up to {OWN} of your own.
      </p>
      <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Built-in starters">
        {options.map((o) => {
          const on = picked.includes(o.key)
          return (
            <button
              key={o.key}
              type="button"
              aria-pressed={on}
              disabled={!on && picked.length >= PICK}
              onClick={() => toggle(o.key)}
              className={cn(chip, on && chipOn)}
            >
              {o.label}
            </button>
          )
        })}
      </div>
      <p className="mt-2 text-xs text-muted">
        {picked.length} of {PICK} picked
      </p>
      <div className="mt-4 flex flex-col gap-2">
        {own.map((value, i) => (
          <label key={i} className="flex flex-col gap-1 text-sm">
            Your own starter {i + 1}
            <input
              value={value}
              maxLength={120}
              placeholder={i === 0 ? 'e.g. A lesson from my classroom' : 'Optional'}
              onChange={(e) => setOwn(own.map((o, j) => (j === i ? e.target.value : o)))}
              className={field}
            />
          </label>
        ))}
      </div>
      <button
        type="button"
        disabled={!changed || !picked.length || save.isPending}
        onClick={() =>
          save.mutate({
            idea_starters: picked,
            custom_starters: own.map((o) => o.trim()).filter(Boolean),
          })
        }
        className={cn(secondary, 'mt-4')}
      >
        {save.isPending ? 'Saving…' : 'Save starters'}
      </button>
      {save.isSuccess && !changed && (
        <p role="status" className="mt-2 text-sm text-muted">
          Saved. They're under the message box now.
        </p>
      )}
      {save.error && <ErrorNote className="mt-2">{save.error.message}</ErrorNote>}
    </section>
  )
}
