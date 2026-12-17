import { useContext, useEffect, useId, useState } from 'react'
import {
  useMarkRepliesSeen,
  useMyFeedback,
  useSendFeedback,
  type Feedback,
  type FeedbackKind,
} from '../api/feedback'
import { useZone } from '../api/me'
import { chip, chipOn, field } from '../lib/ui'
import { BehindProfile } from '../lib/profileWindow'
import { cn } from '../lib/utils'
import { ErrorNote } from './ErrorNote'
import { Icon } from './Icon'
import { Button } from './ui/button'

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
 * FR-64: Profile → Feedback (17 Dec 2026; a dialog from the sidebar until then). One box to
 * the team, with the page you were on behind Profile; below it your earlier messages and the
 * team's replies. Opening it marks replies as seen (the sidebar's avatar shows a dot until then).
 */
export function FeedbackPanel() {
  const mine = useMyFeedback()
  const unseen = mine.data?.unseen_replies ?? 0
  const { mutate: markSeen } = useMarkRepliesSeen()

  useEffect(() => {
    if (unseen) markSeen()
  }, [unseen, markSeen])

  return <FeedbackForm items={mine.data?.items ?? []} />
}

/** Replies from the team you haven't opened Profile → Feedback to read yet. */
export function useUnseenReplies(): number {
  return useMyFeedback().data?.unseen_replies ?? 0
}

function FeedbackForm({ items }: { items: Feedback[] }) {
  const [kind, setKind] = useState<FeedbackKind>('bug')
  const [message, setMessage] = useState('')
  const send = useSendFeedback()
  // Profile is a window over the page you were on: that page is the useful one to report.
  const page = useContext(BehindProfile)
  const zone = useZone()
  const boxId = useId()
  const ok = message.trim().length >= 3

  return (
    <>
      <p className="mt-4 text-sm text-muted">
        A bug, an idea or anything else. It goes to the Voxlace team with the page you were on, and
        our reply shows here.
      </p>
      {send.isSuccess ? (
        <div role="status" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-sm">
          <span className="flex items-start gap-2 text-success">
            <Icon name="check" className="mt-0.5 size-4 flex-none" />
            Sent. Thank you, it's with the team.
          </span>
          <button
            type="button"
            onClick={() => {
              setMessage('')
              send.reset()
            }}
            className="text-muted underline underline-offset-4 hover:text-ink"
          >
            Send another
          </button>
        </div>
      ) : (
        <form
          className="mt-4 flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (ok) send.mutate({ kind, message, page: page.slice(0, 200) })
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
          <div className="flex justify-end">
            <Button type="submit" variant="primary" disabled={!ok || send.isPending}>
              {send.isPending ? 'Sending…' : 'Send feedback'}
            </Button>
          </div>
        </form>
      )}

      {items.length > 0 && (
        <section aria-label="Your feedback" className="mt-8 border-t border-line pt-6">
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
