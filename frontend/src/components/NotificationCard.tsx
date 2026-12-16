import { useState } from 'react'
import { ErrorNote } from './ErrorNote'
import { Confirmed } from './StatusPill'
import { Link } from 'react-router'
import { usePatchAnyDraft } from '../api/drafts'
import { useZone } from '../api/me'
import { useScheduleDraft } from '../api/threads'
import type { DraftRow } from '../api/types'
import { dayPhrase, lateness, type NoticeKind } from '../lib/notifications'
import { LABEL } from '../lib/platforms'
import { markRead, markUnread, noticeKey } from '../lib/seenNotices'
import { formatEdited, formatShort } from '../lib/time'
import { Button } from './ui/button'
import { useHandOff } from '../lib/useHandOff'
import { cn } from '../lib/utils'
import { ConfirmDialog } from './ConfirmDialog'
import { HandOffPrompt } from './HandOffPrompt'
import { Icon, type IconName } from './Icon'
import { PlatformMark } from './PlatformMark'
import { Spinner } from './Spinner'
import { WhenPicker } from './WhenPicker'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover'
import { SheetClose } from './ui/sheet'
import { Tooltip } from './ui/tooltip'

/** The status pill: words and an icon, never colour alone. Red only for a real failure. */
const STATUS: Record<NoticeKind, { label: string; icon: IconName; className: string }> = {
  failed: { label: "Couldn't post", icon: 'alert', className: 'bg-danger/10 text-danger' },
  missed: { label: 'Missed', icon: 'clock', className: 'bg-sunken text-ink' },
  due: { label: 'Due now', icon: 'clock', className: 'bg-sunken text-ink' },
  upcoming: { label: 'Scheduled', icon: 'calendar', className: 'bg-success-soft text-success' },
  completed: { label: 'Posted', icon: 'check', className: 'bg-success-soft text-success' },
}

// Compact (owner, 30 Nov 2026): small, never bold. The same Button variants as everywhere
// (Change time outlined, Send now green), only smaller. Touch screens still get 44px (index.css).
const button = 'min-h-8 px-3 text-xs font-normal'

/**
 * One notification (DESIGN.md §2, FR-35, FR-36, FR-42; redesigned 30 Nov 2026 after the
 * owner's reference): the platform and time, a status pill, the post's words in bold, one
 * sentence on what's happening, then its actions and "Open draft →". Every action is the
 * real one, and using it marks the notification read (this browser only).
 */
export function NotificationCard({
  draft,
  kind,
  now,
  read,
  onDone,
}: {
  draft: DraftRow
  kind: NoticeKind
  now: Date
  read: boolean
  onDone: (message: string) => void
}) {
  const zone = useZone()
  const key = noticeKey(draft, kind)
  const touch = () => markRead([key])
  const status = STATUS[kind]
  const title =
    draft.text
      .split('\n')
      .map((l) => l.trim())
      .find(Boolean) ?? ''
  const when =
    kind === 'completed'
      ? formatEdited(draft.published_at ?? '', zone)
      : draft.scheduled_for
        ? formatShort(draft.scheduled_for, zone)
        : ''

  return (
    <li
      className={cn(
        'relative rounded-panel border p-3 transition-colors duration-(--duration) ease-(--ease)',
        kind === 'failed' ? 'border-danger/30 bg-danger/[0.04]' : 'border-line bg-surface',
      )}
    >
      {!read && (
        <span
          aria-hidden="true"
          className="absolute top-[18px] left-1 size-1.5 rounded-full bg-primary"
        />
      )}
      <div className="flex gap-2.5">
        <span className="grid size-7 flex-none place-items-center rounded-full bg-sunken">
          <PlatformMark platform={draft.platform} className="size-3.5" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-h-7 items-center gap-1.5 text-xs">
            <span className="min-w-0 truncate">
              <span className="text-ink">{LABEL[draft.platform]}</span>
              {when && <span className="text-muted tabular-nums"> · {when}</span>}
            </span>
            {!read && <span className="sr-only">Unread.</span>}
            <span
              className={cn(
                'ml-auto inline-flex flex-none items-center gap-1 rounded-full px-1.5 py-px text-[0.6875rem]',
                status.className,
              )}
            >
              <Icon name={status.icon} className="size-3" />
              {status.label}
            </span>
            <CardMenu draft={draft} kind={kind} read={read} noticeKey={key} onDone={onDone} />
          </div>
          <p className="mt-0.5 line-clamp-2 text-sm text-ink">{title}</p>
          <p className="mt-0.5 text-xs text-muted">{sentence(draft, kind, now, zone)}</p>
        </div>
      </div>
      {/* The actions use the card's full width, so they fit one row on a phone. */}
      {kind === 'completed' ? (
        <div className="mt-2">
          <OpenDraft draft={draft} label="View draft" onOpen={touch} />
        </div>
      ) : kind === 'upcoming' ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <SheetClose asChild>
            <Button asChild className={button}>
              <Link to={draftLink(draft)} onClick={touch}>
                Edit
              </Link>
            </Button>
          </SheetClose>
          <ChangeTime draft={draft} label="Change time" onDone={onDone} onOpen={touch} />
        </div>
      ) : (
        <PostActions draft={draft} kind={kind} onDone={onDone} onAct={touch} />
      )}
    </li>
  )
}

/** One sentence from real data: what's happening and, when it's late, how late. */
function sentence(draft: DraftRow, kind: NoticeKind, now: Date, zone?: string): string {
  const late = lateness(draft.scheduled_for, now)
  switch (kind) {
    case 'failed':
      return `The bot couldn't post it: ${draft.bot_error}`
    case 'missed':
      return `Not marked as posted yet · ${late}`
    case 'due':
      return late.startsWith('Due')
        ? `${late}. Send it when you're ready.`
        : `It's time to post it · ${late}`
    case 'upcoming':
      return draft.scheduled_for
        ? `Scheduled for ${dayPhrase(draft.scheduled_for, zone, now)}.`
        : ''
    case 'completed':
      return 'Marked as posted.'
  }
}

/** Missed, due and failed: Send now (or Retry), Change time, and Open draft →. */
function PostActions({
  draft,
  kind,
  onDone,
  onAct,
}: {
  draft: DraftRow
  kind: NoticeKind
  onDone: (message: string) => void
  onAct: () => void
}) {
  const hand = useHandOff(draft)
  if (hand.asked) return <HandOffPrompt hand={hand} className="mt-3" />
  return (
    <>
      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <Tooltip content={hand.detail}>
          <Button
            variant="success"
            // aria-disabled, not disabled: focus stays on the button while it works.
            aria-disabled={hand.posting}
            aria-busy={hand.posting}
            onClick={() => {
              if (hand.posting) return
              onAct()
              void hand.post()
            }}
            className={cn(button, hand.posting && 'cursor-progress opacity-60')}
          >
            {hand.posting && <Spinner className="size-3.5" />}
            {hand.posting ? 'Posting…' : kind === 'failed' && hand.viaBot ? 'Retry' : hand.label}
          </Button>
        </Tooltip>
        <ChangeTime draft={draft} label="Change time" onDone={onDone} onOpen={onAct} />
        <span className="ml-auto">
          <OpenDraft draft={draft} label="Open draft" onOpen={onAct} />
        </span>
      </div>
      <div aria-live="polite" className="text-xs">
        {hand.note && (
          <p className="mt-2">
            <Confirmed>{hand.note}</Confirmed>
          </p>
        )}
        {hand.failed && <ErrorNote className="mt-2">{hand.failed}</ErrorNote>}
      </div>
    </>
  )
}

/** ⋯: read or unread, and Unschedule for a planned post (asks first; it stays approved). */
function CardMenu({
  draft,
  kind,
  read,
  noticeKey: key,
  onDone,
}: {
  draft: DraftRow
  kind: NoticeKind
  read: boolean
  noticeKey: string
  onDone: (message: string) => void
}) {
  const patch = usePatchAnyDraft()
  const [confirming, setConfirming] = useState(false)
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`More for this ${LABEL[draft.platform]} notification`}
          className="-mr-1.5 grid size-7 flex-none place-items-center rounded-control text-muted hover:bg-sunken hover:text-ink"
        >
          <Icon name="more" className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          <DropdownMenuItem onSelect={() => (read ? markUnread(key) : markRead([key]))}>
            <Icon name={read ? 'dot' : 'check'} className="size-4" />
            {read ? 'Mark as unread' : 'Mark as read'}
          </DropdownMenuItem>
          {kind === 'upcoming' && (
            <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
              <Icon name="x" className="size-4" />
              Unschedule
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {kind === 'upcoming' && (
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
      )}
    </>
  )
}

/** The calendar's time picker in a popover (POST /drafts/{id}/schedule). */
function ChangeTime({
  draft,
  label,
  onDone,
  onOpen,
}: {
  draft: DraftRow
  label: string
  onDone: (message: string) => void
  onOpen: () => void
}) {
  const zone = useZone()
  const schedule = useScheduleDraft()
  const [open, setOpen] = useState(false)
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        if (o) onOpen()
        setOpen(o)
      }}
    >
      <PopoverTrigger asChild>
        <Button className={button}>{label}</Button>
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
        {schedule.error && <ErrorNote className="mt-2">{schedule.error.message}</ErrorNote>}
      </PopoverContent>
    </Popover>
  )
}

const draftLink = (d: DraftRow) => (d.thread_id ? `/chat/${d.thread_id}` : `/drafts/${d.id}`)

/** "Open draft →": a quiet link; opening it closes the panel so the page is in view. */
function OpenDraft({
  draft,
  label,
  onOpen,
}: {
  draft: DraftRow
  label: string
  onOpen: () => void
}) {
  return (
    <SheetClose asChild>
      <Link
        to={draftLink(draft)}
        onClick={onOpen}
        className="inline-flex min-h-8 items-center gap-1 rounded-control text-xs text-ink underline-offset-4 hover:underline"
        data-button
      >
        {label}
        <Icon name="arrow-right" className="size-3" />
      </Link>
    </SheetClose>
  )
}
