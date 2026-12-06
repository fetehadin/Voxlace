import { useProfile, useSaveProfile } from '../../api/profile'
import { ErrorNote } from '../../components/ErrorNote'

/**
 * Profile → Voice & posts → "Fix mistakes after I edit" (6 Dec 2026): Save edit fixes only
 * spelling, grammar, punctuation and spacing in your words. On by default; off for people who
 * break the rules on purpose.
 */
export function FixAfterEdit() {
  const profile = useProfile().data
  const save = useSaveProfile()
  if (!profile) return null
  const on = profile.fix_after_edit ?? true
  return (
    <section aria-labelledby="fix-after-edit-title" className="mt-10">
      <h2 id="fix-after-edit-title" className="font-semibold">
        Your edits
      </h2>
      <label className="mt-3 flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={on}
          disabled={save.isPending}
          onChange={(e) => save.mutate({ fix_after_edit: e.target.checked })}
          className="mt-1 size-4 flex-none accent-(--ink)"
        />
        <span>
          <span className="block">Fix mistakes after I edit</span>
          <span className="block text-sm text-muted">
            When you save your own changes, Voxlace fixes spelling, grammar and spacing only, and
            shows what it changed. Your words, hashtags, links and numbers stay as you wrote them.
          </span>
        </span>
      </label>
      {save.error && <ErrorNote className="mt-2">{save.error.message}</ErrorNote>}
    </section>
  )
}
