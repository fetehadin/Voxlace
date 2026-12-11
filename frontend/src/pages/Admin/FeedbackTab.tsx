import { useId, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useAdminFeedback, useUpdateFeedback, type AdminFeedback } from '../../api/admin'
import type { FeedbackStatus } from '../../api/feedback'
import { useZone } from '../../api/me'
import { ErrorNote } from '../../components/ErrorNote'
import { PanelSkeleton } from '../../components/Skeleton'
import { chip, chipOn, field, primary } from '../../lib/ui'
import { cn } from '../../lib/utils'

const FILTERS: { value: FeedbackStatus | 'all'; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'in_progress', label: 'In progress' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'archived', label: 'Archived' },
  { value: 'all', label: 'All' },
]
const STATUS_LABEL: Record<FeedbackStatus, string> = {
  new: 'New',
  in_progress: 'In progress',
  resolved: 'Resolved',
  archived: 'Archived',
}
const KIND_LABEL = { bug: 'Bug', idea: 'Idea', praise: 'Praise', other: 'Other' } as const

/** FR-64: the feedback inbox. Any admin sets the status and writes the reply the sender sees. */
export function FeedbackTab() {
  const [params, setParams] = useSearchParams()
  const status = (params.get('status') as FeedbackStatus | 'all' | null) ?? 'new'
  const q = useAdminFeedback(status)

  return (
    <section aria-label="Feedback" className="mt-6">
      <div role="group" aria-label="Show" className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={status === f.value}
            onClick={() => setParams(f.value === 'new' ? {} : { status: f.value })}
            className={cn(chip, status === f.value && chipOn)}
          >
            {f.label}
          </button>
        ))}
      </div>
      {q.isPending ? (
        <PanelSkeleton />
      ) : q.isError ? (
        <ErrorNote className="mt-6">{q.error.message}</ErrorNote>
      ) : q.data.items.length === 0 ? (
        <p className="mt-8 text-muted">
          {status === 'new' ? 'Nothing new. You’re all caught up.' : 'Nothing here.'}
        </p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {q.data.items.map((f) => (
            <Item key={f.id} f={f} />
          ))}
        </ul>
      )}
    </section>
  )
}

function Item({ f }: { f: AdminFeedback }) {
  const zone = useZone()
  const update = useUpdateFeedback()
  const [reply, setReply] = useState(f.reply ?? '')
  const replyId = useId()
  const statusId = useId()
  const changed = reply.trim() !== (f.reply ?? '')

  return (
    <li className="rounded-panel border border-line bg-surface p-4">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
        <span
          className={cn(
            'rounded-full border px-2 py-px',
            f.kind === 'bug'
              ? 'border-danger/40 bg-danger-soft text-danger'
              : 'border-edge text-ink',
          )}
        >
          {KIND_LABEL[f.kind]}
        </span>
        <Link
          to={`/admin/users/${f.user_id}`}
          className="text-ink underline-offset-4 hover:underline"
        >
          {f.email}
        </Link>
        <span>
          {new Intl.DateTimeFormat('en-GB', {
            dateStyle: 'medium',
            timeStyle: 'short',
            timeZone: zone,
          }).format(new Date(f.created_at))}
        </span>
        {f.page && <span className="font-mono">{f.page}</span>}
      </p>
      <p className="mt-2 text-md whitespace-pre-wrap">{f.message}</p>

      <form
        className="mt-3 flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          update.mutate({
            id: f.id,
            status: f.status === 'new' ? 'resolved' : f.status,
            reply: reply.trim(),
          })
        }}
      >
        <label htmlFor={replyId} className="text-xs font-semibold">
          Reply (they see it in Send feedback)
        </label>
        <textarea
          id={replyId}
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          rows={2}
          maxLength={4000}
          className={cn(field, 'py-2')}
        />
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={statusId} className="sr-only">
            Status
          </label>
          <select
            id={statusId}
            value={f.status}
            disabled={update.isPending}
            onChange={(e) => update.mutate({ id: f.id, status: e.target.value as FeedbackStatus })}
            className={cn(field, 'w-auto')}
          >
            {Object.entries(STATUS_LABEL).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
          <button type="submit" disabled={!changed || update.isPending} className={primary}>
            {f.reply ? 'Update reply' : 'Send reply'}
          </button>
          {update.isSuccess && !changed && (
            <span role="status" className="text-sm text-success">
              Saved.
            </span>
          )}
        </div>
        {f.status === 'new' && (
          <p className="text-xs text-muted">Sending a reply marks it Resolved.</p>
        )}
        {update.isError && <ErrorNote>{update.error.message}</ErrorNote>}
      </form>
    </li>
  )
}
