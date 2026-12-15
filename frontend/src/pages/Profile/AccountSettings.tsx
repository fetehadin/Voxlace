import { useState } from 'react'
import { BuiltBy } from '../../components/BuiltBy'
import { ErrorNote } from '../../components/ErrorNote'
import { Link } from 'react-router'
import { downloadExport, useDeleteAccount, useUsage } from '../../api/account'
import { supabase } from '../../lib/auth'
import { Button } from '../../components/ui/button'

const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' })

/** Profile → Settings: today's usage (FR-30), export and delete (FR-38), status, log out. */
export function AccountSettings() {
  const usage = useUsage()
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')

  async function exportNow() {
    setExporting(true)
    setExportError('')
    try {
      await downloadExport()
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'The export failed.')
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-6">
      {usage.data && (
        <p className="text-sm">
          Today: <b className="tabular-nums">{usage.data.drafts}</b> of {usage.data.draft_limit}{' '}
          drafts and revisions, <b className="tabular-nums">{usage.data.posts}</b> of{' '}
          {usage.data.post_limit} posts learned.{' '}
          <span className="text-muted">
            Resets at {time.format(new Date(usage.data.resets_at))}.
            {usage.data.own_key && " Drafts written with your own AI key aren't counted."}
          </span>
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <Button onClick={() => void exportNow()} disabled={exporting}>
          {exporting ? 'Preparing…' : 'Export my data'}
        </Button>
        <Button asChild>
          <Link to="/welcome">How Voxlace works</Link>
        </Button>
        <Button asChild>
          <Link to="/status">System status</Link>
        </Button>
        {supabase && <Button onClick={() => supabase?.auth.signOut()}>Log out</Button>}
      </div>
      {exportError && <ErrorNote>{exportError}</ErrorNote>}

      <DeleteAccount />

      <p className="border-t border-line pt-4 text-xs">
        Voxlace · <BuiltBy />
      </p>
    </div>
  )
}

function DeleteAccount() {
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState('')
  const remove = useDeleteAccount()

  if (remove.isSuccess)
    return (
      <p role="status" className="text-sm">
        Everything is deleted. You can close this page.
      </p>
    )

  return (
    <section aria-labelledby="delete" className="rounded-panel border border-line p-4">
      <h3 id="delete" className="font-semibold text-danger">
        Delete all my data
      </h3>
      <p className="mt-1 text-sm text-muted">
        Removes your imported posts and what Voxlace learned from them, your profile and cards,
        check-ins, drafts and their history. This can't be undone. Export first if you want a copy.
      </p>
      {open ? (
        <form
          className="mt-3 flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            remove.mutate(typed, { onSuccess: () => void supabase?.auth.signOut() })
          }}
        >
          <label className="text-sm">
            Type <b>delete</b> to confirm
            <input
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              className="mt-1 block min-h-10 rounded-control border border-edge bg-surface px-3"
            />
          </label>
          <Button
            type="submit"
            variant="danger"
            disabled={typed.trim().toLowerCase() !== 'delete' || remove.isPending}
          >
            {remove.isPending ? 'Deleting…' : 'Delete everything'}
          </Button>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </form>
      ) : (
        <Button onClick={() => setOpen(true)} className="mt-3">
          Delete all my data…
        </Button>
      )}
      {remove.isError && <ErrorNote className="mt-2">{remove.error.message}</ErrorNote>}
    </section>
  )
}
