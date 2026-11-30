import { useState } from 'react'
import { Link } from 'react-router'
import { usePatchAnyDraft } from '../api/drafts'
import { useZone } from '../api/me'
import { useScheduleDraft } from '../api/threads'
import type { DraftRow } from '../api/types'
import { LABEL } from '../lib/platforms'
import { lateness, type NoticeKind } from '../lib/notifications'
import { formatEdited, formatShort } from '../lib/time'
import { ghost, primary, secondary } from '../lib/ui'
import { useHandOff } from '../lib/useHandOff'
import { cn } from '../lib/utils'
import { ConfirmDialog } from './ConfirmDialog'
import { HandOffPrompt } from './HandOffPrompt'
import { Icon, type IconName } from './Icon'
import { PlatformMark } from './PlatformMark'
import { Spinner } from './Spinner'
import { WhenPicker } from './WhenPicker'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { SheetClose } from './ui/sheet'
import { Tooltip } from './ui/tooltip'

/** The status in words with an icon, never colour alone. Red is only for a real failure. */
const STATUS: Record<NoticeKind, { label: string; icon: IconName; className: string }> = {
  failed: { label: "Couldn't post", icon: 'alert', className: 'text-danger' },
  missed: { label: 'Missed', icon: 'clock', className: 'text-ink' },
  due: { label: 'Due now', icon: 'clock', className: 'text-ink' },
  upcoming: { label: 'Scheduled', icon: 'calendar', className: 'text-muted' },
  completed: { label: 'Posted', icon: 'check', className: 'text-muted' },
}

const compact = 'min-h-9 px-3.5'
/** Text-only actions sit closer, so a card's actions fit one row on a phone. */
const compactGhost = 'min-h-9 px-2.5'

/**
 * One notification (DESIGN.md §2, FR-35, FR-36, FR-42): the platform, a status, the post's
 * first lines, its time and how late it is, then the actions that fit its kind. Every action
 * is the real one: Send now and Retry go through the shared hand-off (approved posts only,
 * rule 4; the bot posts a Telegram one exactly once), Change time is the calendar's picker,
 * Unschedule asks first. `onDone` tells the panel what happened, for its live region.
 */
export function NotificationCard({
  draft,
  kind,
  now,
  onDone,
}: {
  draft: DraftRow
  kind: NoticeKind
  now: Date
  onDone: (message: string) => void
}) {
  const zone = useZone()
  const status = STATUS[kind]
  const firstLines = draft.text
    .split('\n')
    .filter((l) => l.trim())
    .slice(0, 2)
    .join(' ')
  const when = draft.scheduled_for ? formatShort(draft.scheduled_for, zone) : ''
  const late = kind === 'missed' || kind === 'due' || kind === 'failed'
  const meta =
    kind === 'completed'
      ? `Posted ${formatEdited(draft.published_at ?? '', zone)}`
      : [when, late ? lateness(draft.scheduled_for, now) : ''].filter(Boolean).join(' · ')

  return (
    <li
      className={cn(
        'rounded-panel border bg-surface p-4',
        kind === 'failed' ? 'border-danger/40' : 'border-line',
      )}
    >
      <div className="flex items-center gap-2 text-sm">
        <PlatformMark platform={draft.platform} className="size-4" />
        <span className="font-semibold">{LABEL[draft.platform]}</span>
        <span className={cn('ml-auto inline-flex items-center gap-1 text-xs', status.className)}>
          <Icon name={status.icon} className="size-3.5" />
          {status.label}
        </span>
      </div>
      <p className="mt-2 line-clamp-2 text-sm text-ink">{firstLines}</p>
      {meta && <p className="mt-1.5 text-xs text-muted tabular-nums">{meta}</p>}
      {kind === 'completed' ? (
        <div className="mt-3">
          <ViewDraft draft={draft} />
        </div>
      ) : kind === 'upcoming' ? (
        <UpcomingActions draft={draft} onDone={onDone} />
      ) : (
        <PostActions draft={draft} kind={kind} onDone={onDone} />
      )}
    </li>
  )
}

/** Missed, due now and failed: Send now (or Retry), Change time, and the draft. */
function PostActions({
  draft,
  kind,
  onDone,
}: {
  draft: DraftRow
  kind: NoticeKind
  onDone: (message: string) => void
}) {
  const hand = useHandOff(draft)
  const failed = kind === 'failed'

  if (hand.asked) return <HandOffPrompt hand={hand} className="mt-3" />
  return (
    <>
      {failed && draft.bot_error && (
        <details className="group mt-2 text-xs">
          <summary className="inline-flex cursor-pointer items-center gap-1 text-muted hover:text-ink">
            <Icon
              name="chevron-right"
              className="size-3.5 transition-transform group-open:rotate-90"
            />
            Details
          </summary>
          <p className="mt-1 text-danger">The bot couldn't post it: {draft.bot_error}</p>
        </details>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <Tooltip content={hand.detail}>
          <button
            type="button"
            // aria-disabled, not disabled: focus stays on the button while it works.
            aria-disabled={hand.posting}
            aria-busy={hand.posting}
            onClick={() => {
              if (!hand.posting) void hand.post()
            }}
            className={cn(primary, compact, hand.posting && 'cursor-progress opacity-60')}
          >
            {hand.posting && <Spinner className="size-3.5" />}
            {hand.posting ? 'Posting…' : failed && hand.viaBot ? 'Retry' : hand.label}
          </button>
        </Tooltip>
        {failed ? <EditDraft draft={draft} /> : <ChangeTime draft={draft} onDone={onDone} />}
        {failed ? <ChangeTime draft={draft} onDone={onDone} quiet /> : <ViewDraft draft={draft} />}
      </div>
      <div aria-live="polite" className="text-xs">
        {hand.note && <p className="mt-2 text-muted">{hand.note}</p>}
        {hand.failed && (
          <p role="alert" className="mt-2 text-danger">
            {hand.failed}
          </p>
        )}
      </div>
    </>
  )
}

/** Upcoming: the draft, Change time, and Unschedule (asks first; it stays approved). */
function UpcomingActions({
  draft,
  onDone,
}: {
  draft: DraftRow
  onDone: (message: string) => void
}) {
  const patch = usePatchAnyDraft()
  const [confirming, setConfirming] = useState(false)
  return (
    <div className="mt-3 flex flex-wrap items-center gap-1.5">
      <ViewDraft draft={draft} />
      <ChangeTime draft={draft} onDone={onDone} />
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className={cn(ghost, compactGhost, 'ml-auto')}
      >
        Unschedule
      </button>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Take this post off the calendar?"
        description="It stays approved, with no time. Nothing is posted until you give it a time again."
        confirm="Unschedule"
        keep="Keep the time"
        busy={patch.isPending}
        error={patch.error?.message}
        onConfirm={() =>
          patch.mutate(
            { id: draft.id, scheduled_for: null },
            {
              onSuccess: () => {
                setConfirming(false)
                onDone(`${LABEL[draft.platform]} post taken off the calendar.`)
              },
            },
          )
        }
      />
    </div>
  )
}

/** The calendar's time picker in a popover (POST /drafts/{id}/schedule). */
function ChangeTime({
  draft,
  onDone,
  quiet = false,
}: {
  draft: DraftRow
  onDone: (message: string) => void
  quiet?: boolean
}) {
  const zone = useZone()
  const schedule = useScheduleDraft()
  const [open, setOpen] = useState(false)
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className={cn(quiet ? ghost : secondary, quiet ? compactGhost : compact)}>
        Change time
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80">
        <WhenPicker
          id={`notice-${draft.id}`}
          zone={zone}
          busy={schedule.isPending}
          submit="Save time"
          onPick={(day, at) =>
            schedule.mutate(
              { draftId: draft.id, day, at },
              {
                onSuccess: (r) => {
                  setOpen(false)
                  onDone(
                    `${LABEL[draft.platform]} post moved to ${formatShort(r.scheduled_for, zone)}.`,
                  )
                },
              },
            )
          }
          onCancel={() => setOpen(false)}
        />
        {schedule.error && (
          <p role="alert" className="mt-2 text-sm text-danger">
            {schedule.error.message}
          </p>
        )}
      </PopoverContent>
    </Popover>
  )
}

const draftLink = (d: DraftRow) => (d.thread_id ? `/chat/${d.thread_id}` : `/drafts/${d.id}`)

/** Opening the draft closes the panel, so the page it opens is in view. */
function ViewDraft({ draft }: { draft: DraftRow }) {
  return (
    <SheetClose asChild>
      <Link to={draftLink(draft)} className={cn(ghost, compactGhost)} data-button>
        View draft
      </Link>
    </SheetClose>
  )
}

function EditDraft({ draft }: { draft: DraftRow }) {
  return (
    <SheetClose asChild>
      <Link to={draftLink(draft)} className={cn(secondary, compact)} data-button>
        Edit draft
      </Link>
    </SheetClose>
  )
}
