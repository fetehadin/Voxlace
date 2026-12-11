import { useEffect, useId, useState } from 'react'
import { useLocation } from 'react-router'
import {
  useMarkRepliesSeen,
  useMyFeedback,
  useSendFeedback,
  type Feedback,
  type FeedbackKind,
} from '../api/feedback'
import { useZone } from '../api/me'
import { chip, chipOn, field, navItem, primary, secondary } from '../lib/ui'
import { cn } from '../lib/utils'
import { ErrorNote } from './ErrorNote'
import { Icon } from './Icon'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog'

const KINDS: { value: FeedbackKind; label: string }[] = [
  { value: 'bug', label: 'Bug' },
  { value: 'idea', label: 'Idea' },
  { value: 'praise', label: 'Praise' },
  { value: 'other', label: 'Other' },
]

const STATUS: Record<Feedback['status'], string> = {
  new: 'Sent',
  in_progress: 'Being looked at',
  resolved: 'Done',
  archived: 'Closed',
}

/**
 * FR-64: "Send feedback" in the sidebar and the phone menu. One box to the team, with the page
 * it came from; below it your earlier messages and the team's replies. A dot says a reply is
 * waiting; opening the dialog marks replies as seen.
 */
export function FeedbackDialog({ collapsed = false }: { collapsed?: boolean }) {
  const [open, setOpen] = useState(false)
  const mine = useMyFeedback()
  const unseen = mine.data?.unseen_replies ?? 0
  const seen = useMarkRepliesSeen()
  const { mutate: markSeen } = seen

  useEffect(() => {
    if (open && unseen) markSeen()
  }, [open, unseen, markSeen])

  const label = unseen
    ? `Send feedback, ${unseen} new ${unseen === 1 ? 'reply' : 'replies'}`
    : 'Send feedback'
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label={collapsed ? label : undefined}
        className={cn(navItem, collapsed && 'size-10 justify-center px-0')}
      >
        <span className="relative">
          <Icon name="megaphone" className="size-[18px] flex-none" />
          {unseen > 0 && (
            <span
              aria-hidden="true"
              className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-primary"
            />
          )}
        </span>
        {!collapsed && (
          <span className="truncate">
            Send feedback
            {unseen > 0 && <span className="sr-only">, {unseen} new replies</span>}
          </span>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <FeedbackForm items={mine.data?.items ?? []} />
      </DialogContent>
    </Dialog>
  )
}

function FeedbackForm({ items }: { items: Feedback[] }) {
  const [kind, setKind] = useState<FeedbackKind>('bug')
  const [message, setMessage] = useState('')
  const send = useSendFeedback()
  const { pathname } = useLocation()
  const zone = useZone()
  const boxId = useId()
  const ok = message.trim().length >= 3

  return (
    <>
      <DialogTitle>Send feedback</DialogTitle>
      <DialogDescription>
        It goes to the Voxlace team with the page you're on. Our reply shows here.
      </DialogDescription>
      {send.isSuccess ? (
        <div role="status" className="flex items-start gap-2 text-sm text-success">
          <Icon name="check" className="mt-0.5 size-4 flex-none" />
          <span>Sent. Thank you, it's with the team.</span>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (ok) send.mutate({ kind, message, page: pathname.slice(0, 200) })
          }}
        >
          <fieldset>
            <legend className="sr-only">What kind</legend>
            <div className="flex flex-wrap gap-2">
              {KINDS.map((k) => (
                <button
                  key={k.value}
                  type="button"
                  aria-pressed={kind === k.value}
                  onClick={() => setKind(k.value)}
                  className={cn(chip, kind === k.value && chipOn)}
                >
                  {k.label}
                </button>
              ))}
            </div>
          </fieldset>
          <label htmlFor={boxId} className="sr-only">
            Your message
          </label>
          <textarea
            id={boxId}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={4000}
            rows={5}
            placeholder={
              kind === 'bug' ? 'What happened? What did you expect?' : 'Tell us in a few words.'
            }
            className={cn(field, 'min-h-28 py-2 text-md')}
          />
          {send.isError && <ErrorNote>{send.error.message}</ErrorNote>}
          <div className="flex justify-end gap-2">
            <DialogClose className={secondary}>Cancel</DialogClose>
            <button type="submit" disabled={!ok || send.isPending} className={primary}>
              {send.isPending ? 'Sending…' : 'Send'}
            </button>
          </div>
        </form>
      )}

      {items.length > 0 && (
        <section aria-label="Your feedback" className="mt-2 border-t border-line pt-4">
          <h3 className="text-sm font-semibold">Your feedback</h3>
          <ul className="mt-2 flex flex-col gap-3">
            {items.slice(0, 10).map((f) => (
              <li key={f.id} className="text-sm">
                <p className="text-xs text-muted">
                  {new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: zone }).format(
                    new Date(f.created_at),
                  )}{' '}
                  · {STATUS[f.status]}
                </p>
                <p className="line-clamp-3 whitespace-pre-wrap">{f.message}</p>
                {f.reply && (
                  <p className="mt-1 rounded-control bg-bubble px-3 py-2 whitespace-pre-wrap">
                    <span className="block text-xs font-semibold">The Voxlace team</span>
                    {f.reply}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
