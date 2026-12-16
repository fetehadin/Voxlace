import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { DraftFiles } from '../../components/DraftFiles'
import { retryIf } from '../../api/client'
import { ErrorNote } from '../../components/ErrorNote'
import { Confirmed, StatusPill } from '../../components/StatusPill'
import { usePatchAnyDraft, useRestoreVersion, useUndoFixes } from '../../api/drafts'
import { useProfile } from '../../api/profile'
import { fixCount, wordDiff } from '../../lib/wordDiff'
import { useMe, useProfileStrength, useZone } from '../../api/me'
import { useTelegram } from '../../api/telegram'
import { useConvertDraft, useScheduleDraft } from '../../api/threads'
import type { DraftRow, ScheduleResult, ThreadCard } from '../../api/types'
import { HandOffPrompt } from '../../components/HandOffPrompt'
import { Icon } from '../../components/Icon'
import { WhenPicker } from '../../components/WhenPicker'
import { LengthCounter } from '../../components/LengthCounter'
import { PlatformMark } from '../../components/PlatformMark'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '../../components/ui/dropdown-menu'
import { Tooltip } from '../../components/ui/tooltip'
import { isMissed } from '../../lib/calendar'
import { LABEL, PLATFORMS, RULES } from '../../lib/platforms'
import { dateIn, formatShort, formatWhen } from '../../lib/time'
import { copyText } from '../../lib/handoff'
import { useHandOff, type HandOff } from '../../lib/useHandOff'
import { Button } from '../../components/ui/button'
import { Chip } from '../../components/ui/chip'
import { MORE_QUICK, QUICK } from '../../lib/quickChanges'
import { iconButton } from '../../lib/ui'
import { cn } from '../../lib/utils'
import { Preview } from '../Editor/Preview'
import { useReveal } from './AiStatus'

export const AGAIN = 'Write another version with the same facts and fresh wording.'
const LANGUAGES = ['English', 'Amharic', 'French', 'Spanish', 'Arabic', 'German']
export const translate = (lang: string) =>
  `Translate it into ${lang}. Keep the meaning, the tone and about the same length.`

/** A chat note in the words the user clicked, not the instruction sent to the AI. */
export function noteText(text: string): string {
  if (text === AGAIN) return 'Another version'
  if (text === 'Edited by hand') return 'Edited by you'
  const lang = /^Translate it into (.+?)\. Keep the meaning/.exec(text)
  return lang ? `Translate into ${lang[1]}` : text
}

/** An older version, folded to its first line (DESIGN.md §4.1). Opens to read or restore. */
export function FoldedCard({
  card,
  draft,
  onRestored,
  from = '',
}: {
  card: ThreadCard
  draft: DraftRow
  /** Restored: the new version is added at the bottom of the chat. */
  onRestored?: () => void
  /** " 2 · Tue 14:05" when the chat has two drafts for this platform (audit P2-3). */
  from?: string
}) {
  const [open, setOpen] = useState(false)
  const restore = useRestoreVersion(draft.id)
  const name = `${LABEL[draft.platform]} draft${from} · v${card.number}`
  const firstLine = card.text.split('\n').find((l) => l.trim()) ?? ''
  return (
    <div className="rounded-panel bg-sunken text-sm text-muted">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-10 w-full items-center gap-2 px-4 py-2 text-left"
      >
        <PlatformMark platform={draft.platform} />
        <span className="flex-none">{name}</span>
        {!open && <span className="min-w-0 truncate">{firstLine}</span>}
        <Icon name={open ? 'chevron-down' : 'chevron-right'} className="ml-auto size-4" />
      </button>
      {open && (
        <div className="px-4 pb-3">
          <p className="text-md leading-writing whitespace-pre-wrap text-ink">{card.text}</p>
          {draft.status !== 'published' && (
            <Button
              size="sm"
              disabled={restore.isPending}
              onClick={() => restore.mutate(card.version_id, { onSuccess: onRestored })}
              className="mt-2"
            >
              Restore v{card.number}
            </Button>
          )}
          {restore.error && <ErrorNote className="mt-1">{restore.error.message}</ErrorNote>}
        </div>
      )}
    </div>
  )
}

/**
 * The newest version of a draft (DESIGN.md §4.1, FR-9, FR-10, FR-11): the text, the length
 * counter and "AI draft". Changes are one click away under the text; Undo goes back a
 * version. One primary action: Approve (it asks only for the day, FR-45), then, once
 * approved, the hand-off (nothing leaves before approval, rule 4).
 */
export function DraftCard({
  card,
  draft,
  previous,
  fresh = false,
  busy = false,
  onRevise,
  onSelectText,
  onChanged,
}: {
  card: ThreadCard
  draft: DraftRow
  /** The version before this one, for Undo. */
  previous?: ThreadCard
  /** Just written: the text arrives with a short reveal. */
  fresh?: boolean
  /** A change is being written for this draft. */
  busy?: boolean
  onRevise: (instruction: string) => void
  onSelectText: (text: string) => void
  /** A hand edit or Undo saved a new version (it is added at the bottom of the chat). */
  onChanged?: () => void
}) {
  const [mode, setMode] = useState<'read' | 'preview' | 'edit' | 'approve' | 'time'>('read')
  const [edited, setEdited] = useState(card.text)
  const [picked, setPicked] = useState<ScheduleResult | null>(null)
  const zone = useZone()
  const name = (useMe().data?.email ?? '').split('@')[0] || 'You'
  const patch = usePatchAnyDraft()
  const schedule = useScheduleDraft()
  const convert = useConvertDraft()
  const restore = useRestoreVersion(draft.id)
  const label = `${LABEL[draft.platform]} draft`
  const textRef = useRef<HTMLParagraphElement>(null)
  const reveal = useReveal(card.text, fresh)
  // Your own edit works on an approved post too, and sends it back to draft with its time kept
  // (API.md, 6 Dec 2026): only approved text goes out. AI changes and Undo: drafts only.
  const editable = draft.status === 'draft' || draft.status === 'approved'
  const revisable = draft.status === 'draft'
  // Save edit fixes spelling, grammar and spacing when the Profile toggle is on (6 Dec 2026).
  const checks = useProfile().data?.fix_after_edit ?? true
  const [copied, setCopied] = useState(false)
  async function copy() {
    if (!(await copyText(card.text))) return
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  // A selection inside the draft scopes the next change (§4.1); mouse, keyboard or touch.
  useEffect(() => {
    function changed() {
      const sel = window.getSelection()
      const el = textRef.current
      if (!sel || !el || sel.isCollapsed || !el.contains(sel.anchorNode)) return
      const text = sel.toString().trim()
      if (text && card.text.includes(text)) onSelectText(text)
    }
    document.addEventListener('selectionchange', changed)
    return () => document.removeEventListener('selectionchange', changed)
  }, [card.text, onSelectText])
  const over = card.length.over
  // "Approve and send" (3 Dec 2026; was "Post now" until 16 Dec): kept here, not in the draft's own view, so its "Did you post it?"
  // survives the card switching to Approved once the click has approved it.
  const quick = useHandOff(draft)
  const error = patch.error ?? schedule.error ?? convert.error ?? restore.error

  function approveOn(day: string, at?: string) {
    schedule.mutate(
      { draftId: draft.id, day, at },
      {
        onSuccess: (r) => {
          setPicked(r)
          setMode('read')
        },
      },
    )
  }

  return (
    <article
      aria-label={`${label}, version ${card.number}`}
      className="rounded-panel border border-line bg-surface p-5"
    >
      <header className="flex items-center gap-2 text-sm">
        {/* The logo is the name (DESIGN.md §5); screen readers hear it. */}
        <PlatformMark platform={draft.platform} className="size-5" />
        <span className="sr-only">{LABEL[draft.platform]} draft</span>
        {card.number > 1 && <span className="text-muted">v{card.number}</span>}
        {draft.status !== 'draft' && <StatusPill status={draft.status} className="max-sm:hidden" />}
        <div className="ml-auto flex items-center gap-0.5">
          {/* Copy text on every live card, drafts too (product owner, 29 Nov 2026): copying
              isn't a hand-off. Send now (copy and open the platform) still waits for Approve
              (CLAUDE.md rule 4). Off over the limit. */}
          {draft.status !== 'discarded' && (
            <Tooltip content={copied ? 'Copied' : 'Copy text'}>
              <button
                type="button"
                aria-label={copied ? 'Copied' : 'Copy text'}
                disabled={over}
                onClick={() => void copy()}
                className={iconButton}
              >
                <Icon name={copied ? 'check' : 'copy'} />
              </button>
            </Tooltip>
          )}
          <Tooltip
            content={mode === 'preview' ? 'Show the text' : 'Preview on ' + LABEL[draft.platform]}
          >
            <button
              type="button"
              aria-label="Preview"
              aria-pressed={mode === 'preview'}
              onClick={() => setMode(mode === 'preview' ? 'read' : 'preview')}
              className={cn(iconButton, mode === 'preview' && 'bg-sunken text-ink')}
            >
              <Icon name="eye" />
            </button>
          </Tooltip>
          {editable && (
            <Tooltip content="Edit by hand">
              <button
                type="button"
                aria-label="Edit by hand"
                aria-pressed={mode === 'edit'}
                onClick={() => {
                  setEdited(card.text)
                  setMode(mode === 'edit' ? 'read' : 'edit')
                }}
                className={cn(iconButton, mode === 'edit' && 'bg-sunken text-ink')}
              >
                <Icon name="pencil" />
              </button>
            </Tooltip>
          )}
          <DropdownMenu>
            <Tooltip content="More">
              <DropdownMenuTrigger aria-label={`More for the ${label}`} className={iconButton}>
                <Icon name="more" />
              </DropdownMenuTrigger>
            </Tooltip>
            <DropdownMenuContent align="end" className="min-w-56">
              {PLATFORMS.filter((p) => p !== draft.platform).map((p) => (
                <DropdownMenuItem
                  key={p}
                  disabled={convert.isPending}
                  onSelect={() => convert.mutate({ draftId: draft.id, platform: p })}
                >
                  <PlatformMark platform={p} />
                  Make {p === 'x' ? 'an' : 'a'} {LABEL[p]} version
                </DropdownMenuItem>
              ))}
              {draft.status !== 'published' && <DropdownMenuSeparator />}
              {draft.status === 'discarded' ? (
                <DropdownMenuItem onSelect={() => patch.mutate({ id: draft.id, status: 'draft' })}>
                  Restore draft
                </DropdownMenuItem>
              ) : (
                draft.status !== 'published' && (
                  <DropdownMenuItem
                    variant="destructive"
                    onSelect={() => patch.mutate({ id: draft.id, status: 'discarded' })}
                  >
                    Discard
                  </DropdownMenuItem>
                )
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {mode === 'edit' ? (
        <form
          className="mt-3"
          onSubmit={(e) => {
            e.preventDefault()
            patch.mutate(
              { id: draft.id, text: edited },
              {
                onSuccess: () => {
                  setMode('read')
                  onChanged?.()
                },
              },
            )
          }}
        >
          <label className="sr-only" htmlFor={`edit-${draft.id}`}>
            Edit the {label}
          </label>
          <textarea
            id={`edit-${draft.id}`}
            value={edited}
            onChange={(e) => setEdited(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && setMode('read')}
            className="block w-full resize-y rounded-control border border-edge bg-surface p-3 text-md leading-writing [field-sizing:content]"
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <LengthCounter text={edited} rule={RULES[draft.platform]} limit={card.length.limit} />
            <Button variant="ghost" onClick={() => setMode('read')} className="ml-auto">
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={patch.isPending || !edited.trim() || edited === card.text}
            >
              {patch.isPending ? (checks ? 'Checking for mistakes…' : 'Saving…') : 'Save edit'}
            </Button>
          </div>
          {draft.status === 'approved' && (
            <p className="mt-2 text-sm text-muted">
              Saving moves it back to drafts, so you approve the new text.
            </p>
          )}
        </form>
      ) : mode === 'preview' ? (
        <div className="mt-3">
          <Preview platform={draft.platform} text={card.text} name={name} />
        </div>
      ) : (
        <p
          ref={textRef}
          aria-busy={!reveal.done}
          className={cn(
            'mt-3 text-md leading-writing whitespace-pre-wrap transition-opacity duration-(--duration)',
            busy && 'opacity-50',
          )}
        >
          {reveal.text}
        </p>
      )}

      {mode === 'read' && <FixNote card={card} draft={draft} editable={editable} />}

      <DraftFiles draft={draft} />

      <footer className="mt-3 flex flex-wrap items-center gap-3 text-xs">
        {mode !== 'edit' && (
          <LengthCounter text={card.text} rule={RULES[draft.platform]} limit={card.length.limit} />
        )}
        <span className="inline-flex items-center gap-1 text-thread">
          <Icon name="nib" className="size-3.5" />
          AI draft
        </span>
        <GeneralStyle />
      </footer>

      {revisable && mode !== 'edit' && (
        <div role="group" aria-label="Quick changes" className="mt-4 flex flex-wrap gap-1.5">
          {QUICK.map((q) => (
            <Chip
              key={q}
              disabled={busy}
              onClick={() => onRevise(q)}
              className="text-muted hover:text-ink"
            >
              {q}
            </Chip>
          ))}
          <Chip
            disabled={busy}
            onClick={() => onRevise(AGAIN)}
            className="text-muted hover:text-ink"
          >
            <Icon name="refresh" className="size-4" />
            Another version
          </Chip>
          <DropdownMenu>
            <DropdownMenuTrigger asChild disabled={busy}>
              <Chip aria-label="More changes" className="text-muted hover:text-ink">
                More
                <Icon name="chevron-down" className="size-4" />
              </Chip>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="min-w-48">
              {MORE_QUICK.map((q) => (
                <DropdownMenuItem key={q} onSelect={() => onRevise(q)}>
                  {q}
                </DropdownMenuItem>
              ))}
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <Icon name="globe" className="size-4" />
                  Translate
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  {LANGUAGES.map((lang) => (
                    <DropdownMenuItem key={lang} onSelect={() => onRevise(translate(lang))}>
                      {lang}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuContent>
          </DropdownMenu>
          {previous && (
            <Tooltip content={`Back to v${previous.number}`}>
              <Chip
                disabled={busy || restore.isPending}
                onClick={() => restore.mutate(previous.version_id, { onSuccess: onChanged })}
                className="text-muted hover:text-ink"
              >
                <Icon name="undo" className="size-4" />
                Undo
              </Chip>
            </Tooltip>
          )}
        </div>
      )}

      <Status
        quick={quick}
        draft={draft}
        zone={zone}
        picked={picked}
        over={over}
        mode={mode}
        busy={schedule.isPending}
        onApprove={() => setMode(mode === 'approve' ? 'read' : 'approve')}
        onChangeTime={() => setMode(mode === 'time' ? 'read' : 'time')}
        onPick={approveOn}
        onCancel={() => setMode('read')}
      />
      {error && (
        <ErrorNote
          className="mt-2"
          onRetry={
            error === convert.error && convert.variables
              ? retryIf(error, () => convert.mutate(convert.variables!))
              : undefined
          }
        >
          {error.message}
        </ErrorNote>
      )}
    </article>
  )
}

function Status({
  quick,
  draft,
  zone,
  picked,
  over,
  mode,
  busy,
  onApprove,
  onChangeTime,
  onPick,
  onCancel,
}: {
  quick: HandOff
  draft: DraftRow
  zone?: string
  picked: ScheduleResult | null
  over: boolean
  mode: string
  busy: boolean
  onApprove: () => void
  onChangeTime: () => void
  onPick: (day: string, at?: string) => void
  onCancel: () => void
}) {
  if (draft.status === 'published')
    return (
      <p className="mt-4 text-sm text-muted">
        Posted{draft.published_at ? ` ${formatWhen(draft.published_at, zone)}` : ''}.
      </p>
    )
  if (draft.status === 'discarded')
    return <p className="mt-4 text-sm text-muted">Discarded. Restore it from the ⋯ menu.</p>

  // Edited after approval (6 Dec 2026): the old time is kept, so approving again is one tap.
  const kept =
    draft.status === 'draft' && draft.scheduled_for && Date.parse(draft.scheduled_for) > Date.now()
      ? draft.scheduled_for
      : null

  if (draft.status === 'draft')
    return (
      <div className="mt-4 border-t border-line pt-4">
        {kept && (
          <p className="mb-3 text-sm text-muted">
            You changed it after approving. Approve it again to keep {formatWhen(kept, zone)}.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2">
          {kept && mode !== 'approve' && (
            <Button
              variant="primary"
              disabled={over || busy}
              onClick={() => onPick(dateIn(new Date(kept), zone), kept)}
            >
              Approve for {formatShort(kept, zone)}
            </Button>
          )}
          <Button
            variant={kept ? 'secondary' : 'primary'}
            disabled={over}
            aria-expanded={mode === 'approve'}
            onClick={onApprove}
          >
            {kept ? 'Pick another time' : 'Approve'}
          </Button>
          {mode !== 'approve' && (
            <Tooltip content={`Approve, then ${quick.detail.toLowerCase()}`}>
              <Button
                disabled={over || quick.posting}
                onClick={() => void quick.post({ approve: true })}
              >
                {quick.posting ? 'Posting…' : 'Approve and send'}
              </Button>
            </Tooltip>
          )}
          {over && <span className="text-sm text-danger">Cut it to fit before approving.</span>}
        </div>
        {mode === 'approve' && (
          <WhenPicker
            id={draft.id}
            zone={zone}
            busy={busy}
            initial={kept}
            submit="Approve for this time"
            onPick={onPick}
            onCancel={onCancel}
          />
        )}
        {mode === 'approve' && <BotWillPost draft={draft} />}
        {quick.failed && <ErrorNote className="mt-2">{quick.failed}</ErrorNote>}
      </div>
    )

  // Approved: on the calendar at the picked hour, with why, and the hand-off.
  return (
    <Approved
      quick={quick}
      draft={draft}
      zone={zone}
      picked={picked}
      over={over}
      mode={mode}
      busy={busy}
      onChangeTime={onChangeTime}
      onPick={onPick}
      onCancel={onCancel}
    />
  )
}

/**
 * An approved draft: when it's planned, and how it leaves. With the Telegram bot connected
 * (FR-36), "Post to Telegram now" sends it to the channel on this click (rule 4); otherwise
 * the hand-off copies the text and opens the platform (FR-12).
 */
/** After approving with a time: what happens at that time, per platform (rule 4: you post). */
const NEXT = {
  x: 'At that time you get a reminder here. One tap opens X with your post ready; you press Post.',
  linkedin:
    'At that time you get a reminder here. One tap copies it and opens LinkedIn; you paste and post.',
  telegram: 'At that time you get a reminder here. One tap copies it for your Telegram channel.',
} as const

function Approved({
  quick,
  draft,
  zone,
  picked,
  over,
  mode,
  busy,
  onChangeTime,
  onPick,
  onCancel,
}: {
  quick: HandOff
  draft: DraftRow
  zone?: string
  picked: ScheduleResult | null
  over: boolean
  mode: string
  busy: boolean
  onChangeTime: () => void
  onPick: (day: string, at?: string) => void
  onCancel: () => void
}) {
  const hand = useHandOff(draft)
  const viaBot = hand.viaBot
  // The homepage's thread ends at an approved post (DESIGN.md §4.5, 7 Dec 2026): while the plan
  // stands, the line above it is teal and ends in a filled dot. A missed time or a bot error
  // keeps the plain line.
  const onTrack =
    !draft.bot_error && !!draft.scheduled_for && !isMissed(draft.scheduled_for, new Date())
  return (
    <div
      data-thread={onTrack || undefined}
      className={cn(
        'relative mt-4 border-t pt-4 text-sm',
        onTrack ? 'border-thread' : 'border-line',
      )}
    >
      {onTrack && (
        <span
          aria-hidden="true"
          className="absolute -top-[4.5px] left-0 size-2 rounded-full bg-thread"
        />
      )}
      {draft.bot_error ? (
        // The bot tried at its time and Telegram said no (ADR 0001): say why, offer a way on.
        <p className="text-danger">
          The bot couldn't post it: {draft.bot_error} Send now or change the time.
        </p>
      ) : (
        draft.scheduled_for &&
        (isMissed(draft.scheduled_for, new Date()) ? (
          <p className="text-danger">
            {formatShort(draft.scheduled_for, zone)} passed. Send now or change the time.
          </p>
        ) : (
          <>
            <p>
              <span className="font-semibold">
                {viaBot ? `Posts to ${hand.botChannel}` : 'Planned for'}
              </span>{' '}
              {formatWhen(draft.scheduled_for, zone)}
            </p>
            {/* What happens next, in words (critique F2, 7 Dec 2026): a tooltip isn't enough
                on a phone or for a screen reader. */}
            <p className="mt-1 text-muted">
              {viaBot ? 'The bot posts it then. Nothing else to do.' : NEXT[draft.platform]}
            </p>
          </>
        ))
      )}
      {picked?.warning && <p className="mt-1 text-signal">{picked.warning}</p>}
      {quick.asked || quick.note ? (
        // Just sent with Approve and send: its question ("Did you post it?") or its note ("Posted to…").
        quick.asked ? (
          <HandOffPrompt hand={quick} className="mt-3" />
        ) : (
          <p className="mt-3 text-muted">{quick.note}</p>
        )
      ) : hand.asked ? (
        // After a hand-off, the same question as every other screen (GLOSSARY: Posted).
        <HandOffPrompt hand={hand} className="mt-3" />
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button
            variant="success"
            disabled={over || hand.posting}
            onClick={() => void hand.post()}
            title={hand.detail}
          >
            {hand.posting ? 'Posting…' : hand.label}
          </Button>
          <Button aria-expanded={mode === 'time'} onClick={onChangeTime}>
            Change time
          </Button>
        </div>
      )}
      {!hand.asked && hand.note && (
        <p aria-live="polite" className="mt-2">
          <Confirmed>{hand.note}</Confirmed>
        </p>
      )}
      {!hand.asked && hand.failed && <ErrorNote className="mt-2">{hand.failed}</ErrorNote>}
      {mode === 'time' && (
        <WhenPicker
          id={draft.id}
          zone={zone}
          busy={busy}
          initial={draft.scheduled_for}
          submit="Save time"
          onPick={onPick}
          onCancel={onCancel}
        />
      )}
    </div>
  )
}

/** Approving a Telegram draft for a connected channel: say plainly that the bot posts it. */
function BotWillPost({ draft }: { draft: DraftRow }) {
  const channel = useTelegram().data?.channel
  if (draft.platform !== 'telegram' || !channel?.can_post) return null
  return (
    <p className="mt-2 text-sm text-muted">The bot posts it to {channel.title} at that time.</p>
  )
}

/**
 * What the mistake check after your edit did (6 Dec 2026): "Fixed 2 mistakes" with Show
 * changes and Undo fixes (your exact words, same version), or why it couldn't check.
 */
function FixNote({
  card,
  draft,
  editable,
}: {
  card: ThreadCard
  draft: DraftRow
  editable: boolean
}) {
  const [show, setShow] = useState(false)
  const undo = useUndoFixes(draft.id)
  if (card.fix === 'fixed' && card.typed_text) {
    const pieces = wordDiff(card.typed_text, card.text)
    const n = fixCount(pieces)
    return (
      <div className="mt-3 text-sm text-muted">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            Edited by you · Fixed {n} {n === 1 ? 'mistake' : 'mistakes'}
          </span>
          <button
            type="button"
            aria-expanded={show}
            onClick={() => setShow(!show)}
            className="underline underline-offset-4 hover:text-ink"
          >
            {show ? 'Hide changes' : 'Show changes'}
          </button>
          {editable && (
            <button
              type="button"
              disabled={undo.isPending}
              onClick={() => undo.mutate(card.version_id)}
              className="underline underline-offset-4 hover:text-ink"
            >
              Undo fixes
            </button>
          )}
        </p>
        {show && (
          <p className="mt-2 rounded-control bg-sunken p-3 leading-writing whitespace-pre-wrap text-ink">
            {pieces.map((p, i) =>
              p.kind === 'same' ? (
                <span key={i}>{p.text}</span>
              ) : p.kind === 'removed' ? (
                <del key={i} className="text-danger">
                  <span className="sr-only">removed: </span>
                  {p.text}
                </del>
              ) : (
                <ins key={i} className="font-semibold no-underline">
                  <span className="sr-only">added: </span>
                  {p.text}
                </ins>
              ),
            )}
          </p>
        )}
        {undo.error && <ErrorNote className="mt-1">{undo.error.message}</ErrorNote>}
      </div>
    )
  }
  const note =
    card.fix === 'clean'
      ? 'Edited by you · No mistakes found'
      : card.fix === 'limit'
        ? "Couldn't check for mistakes: daily limit reached."
        : card.fix === 'busy'
          ? "Couldn't check for mistakes right now. Your words are saved as you wrote them."
          : null
  return note ? <p className="mt-3 text-sm text-muted">{note}</p> : null
}

/**
 * Until the user has imported posts, drafts can't sound like them yet: say so where they judge
 * the draft, with the one step that fixes it (7 Dec 2026). Silent once posts are in, or while
 * the profile strength hasn't loaded, so it never claims a voice either way.
 */
function GeneralStyle() {
  const posts = useProfileStrength().data?.items.find((i) => i.id === 'posts')
  if (!posts || posts.done) return null
  return (
    <span className="text-muted">
      General style ·{' '}
      <Link to="/import" className="text-thread underline underline-offset-4">
        Import your posts to sound like you
      </Link>
    </span>
  )
}
