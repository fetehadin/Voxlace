import { useId, useState } from 'react'
import { ErrorNote } from '../../components/ErrorNote'
import { PageBar } from '../../components/TopBar'
import { useCheckins, useDeleteCheckin, usePatchCheckin } from '../../api/checkins'
import type { Checkin } from '../../api/types'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { Button } from '../../components/ui/button'

const dayFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC', // a check-in's day is a plain date, not a moment in time
})

/**
 * Past check-ins (FR-6: view, edit, delete). Each chat opens with its own check-in and can edit
 * it there; this page also reaches check-ins saved before chats existed, which have no chat.
 */
export function CheckinsPage() {
  const checkins = useCheckins()
  return (
    <div className="mx-auto max-w-column px-4 pt-2 pb-12 md:px-6 md:pb-16">
      <PageBar className="max-w-column px-0 md:px-6">
        <h1 className="text-xl font-semibold tracking-tight">Past check-ins</h1>
      </PageBar>
      <p className="mt-2 text-sm text-muted">
        What you told Voxlace each day. Drafts made from a check-in stay if you change or delete it.
      </p>
      {checkins.isError && <ErrorNote className="mt-6">{checkins.error.message}</ErrorNote>}
      {checkins.data &&
        (checkins.data.items.length ? (
          <ul className="mt-6 flex flex-col">
            {checkins.data.items.map((c) => (
              <CheckinRow key={`${c.id}-${c.updated_at}`} checkin={c} />
            ))}
          </ul>
        ) : (
          <p className="mt-6 text-muted">No check-ins yet. Start a chat to write one.</p>
        ))}
    </div>
  )
}

function CheckinRow({ checkin }: { checkin: Checkin }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(checkin.text)
  const patch = usePatchCheckin()
  const remove = useDeleteCheckin()
  const boxId = useId()
  const day = dayFormat.format(new Date(`${checkin.day}T00:00:00Z`))
  return (
    <li className="border-b border-line py-3">
      <p className="text-xs text-muted">{day}</p>
      {editing ? (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (text.trim())
              patch.mutate({ id: checkin.id, text }, { onSuccess: () => setEditing(false) })
          }}
        >
          <label htmlFor={boxId} className="mt-2 block text-sm font-semibold">
            Check-in text
          </label>
          <textarea
            id={boxId}
            maxLength={4000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="mt-1 block min-h-20 w-full rounded-control border border-edge bg-surface p-2 [field-sizing:content]"
          />
          <div className="mt-2 flex gap-2">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={patch.isPending || !text.trim()}
            >
              Save
            </Button>
            <Button size="sm" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex items-start gap-2">
          <p className="flex-1 whitespace-pre-wrap">{checkin.text}</p>
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <ConfirmDialog
            trigger="Delete"
            triggerClassName="min-h-9 rounded-control px-2 text-sm text-muted hover:bg-sunken hover:text-danger"
            title="Delete this check-in?"
            description="Drafts made from it stay. This can't be undone."
            confirm="Delete check-in"
            busy={remove.isPending}
            error={remove.error?.message}
            onConfirm={() => remove.mutate(checkin.id)}
          />
        </div>
      )}
      {patch.error && <ErrorNote className="mt-1">{patch.error.message}</ErrorNote>}
    </li>
  )
}
