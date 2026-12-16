import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react'
import type { Platform } from '../api/types'
import { ACCEPT } from '../lib/attachments'
import { grow } from '../lib/autoGrow'
import type { Picked } from '../lib/usePickedFiles'
import { LABEL, PLATFORMS } from '../lib/platforms'
import { iconButton } from '../lib/ui'
import { useMedia } from '../lib/useMedia'
import { cn } from '../lib/utils'
import { Icon } from './Icon'
import { MicButton } from './MicButton'
import { PlatformMark } from './PlatformMark'
import { Spinner } from './Spinner'
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from './ui/dropdown-menu'
import { Kbd, Tooltip } from './ui/tooltip'

/** Files in the box (FR-58): the paperclip, dropping and pasting add them. */
export type AttachProps = {
  onFiles: (files: File[]) => void
  items: Picked[]
  onRemove: (id: string) => void
  /** One quiet line under the files: why one wasn't added, or the location warning. */
  note?: string | null
  /** The paperclip's name, e.g. "Add files to the X draft". */
  label?: string
}

/** A "/" command: type /name, then Enter (or pick it from the list). */
export type Command = { name: string; hint: string; run: () => void }

/**
 * The message box (DESIGN.md §4.1, §6): one auto-growing input, Enter sends and Shift+Enter
 * starts a new line, the platform chips sit inside the box, everything else hides behind one
 * Options control. Typing "/" lists commands for power users. Nothing typed is ever cleared
 * on failure: the parent owns the text (NFR-4).
 */
export function Composer({
  label,
  value,
  onChange,
  onSubmit,
  canSubmit,
  busy = false,
  placeholder,
  sendLabel,
  platforms,
  commands = [],
  options,
  onStop,
  rows = 1,
  id,
  menu = 'above',
  maxLength,
  showSendLabel = false,
  shortSendLabel,
  footer,
  attach,
  voice = false,
}: {
  /** The box's accessible name; render a visible label elsewhere with htmlFor={id}. */
  label?: string
  value: string
  onChange: (text: string) => void
  onSubmit: () => void
  canSubmit: boolean
  busy?: boolean
  placeholder: string
  sendLabel: string
  platforms?: { value: Platform[]; onChange: (p: Platform[]) => void }
  commands?: Command[]
  /** Items for the Options menu (DropdownMenuItem); hidden when there are none. */
  options?: ReactNode
  /** While busy: shows Stop instead of Send. */
  onStop?: () => void
  rows?: number
  id?: string
  /** Where "/" commands open: below a box near the top of the page, above one at the bottom. */
  menu?: 'above' | 'below'
  /** The longest text the API accepts, so a long paste stops here instead of failing later. */
  maxLength?: number
  /** Show the send label on the button (the new chat's "Write 2 drafts"), not only an arrow. */
  showSendLabel?: boolean
  /** The button's text on phones, where the full label doesn't fit; must be part of it. */
  shortSendLabel?: string
  /** A quiet line under the box, inside its frame: what Enter will do. */
  footer?: ReactNode
  attach?: AttachProps
  /** FR-60: a mic that writes what you say into the box (logged-in screens only). */
  voice?: boolean
}) {
  const ownId = useId()
  const boxId = id ?? ownId
  const listId = `${boxId}-commands`
  const [active, setActive] = useState(0)
  const [hideCommands, setHideCommands] = useState(false)
  const [dragging, setDragging] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)
  // Firefox and older Safari: grow (or shrink) when text arrives without typing (lib/autoGrow).
  useLayoutEffect(() => grow(box.current), [value])

  // Commands show while the box holds only "/word" (no spaces or new lines yet).
  const query = /^\/\S*$/.test(value) ? value.slice(1).toLowerCase() : null
  const matches = query === null ? [] : commands.filter((c) => c.name.startsWith(query))
  const showCommands = matches.length > 0 && !hideCommands
  const current = matches[Math.min(active, matches.length - 1)]
  // Nothing but Send: it sits beside the text, so the box stays one line tall.
  const inline = !platforms && !options && !attach && !voice
  const [voiceNote, setVoiceNote] = useState<string | null>(null)
  const wide = useMedia('(min-width: 640px)')
  // Phones, like ChatGPT (owner, 11 Dec 2026): the box starts one line tall with its buttons
  // beside the text, and once the text needs a second line the buttons move under it. It
  // stays that way until the box is empty again, so it never jumps back and forth.
  const [tall, setTall] = useState(false)
  const files = attach?.items.length ?? 0
  useLayoutEffect(() => {
    if (wide || inline) return
    if (!value) return setTall(false)
    if (value.includes('\n') || files > 0) return setTall(true)
    const el = box.current
    if (!el) return
    const cs = getComputedStyle(el)
    const line = parseFloat(cs.lineHeight)
    const text = el.scrollHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
    if (line > 0 && text > line * 1.5) setTall(true)
  }, [value, wide, inline, files])
  const oneLine = !wide && !inline && !tall

  function run(c: Command) {
    onChange('')
    setActive(0)
    c.run()
  }

  return (
    <div className="relative">
      {showCommands && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Commands"
          className={cn(
            'absolute inset-x-0 z-20 max-h-64 overflow-y-auto overscroll-contain rounded-panel border border-line bg-composer p-1 shadow-float',
            menu === 'above' ? 'bottom-full mb-2' : 'top-full mt-2',
          )}
        >
          {matches.map((c, i) => (
            <li
              key={c.name}
              id={`${listId}-${c.name}`}
              role="option"
              aria-selected={c === current}
              // A pointer pick must not blur the box first.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => run(c)}
              onMouseEnter={() => setActive(i)}
              className={cn(
                'flex min-h-10 cursor-pointer items-baseline gap-3 rounded-control px-3 py-2 text-sm',
                c === current && 'bg-sunken',
              )}
            >
              <span className="font-mono">/{c.name}</span>
              <span className="text-muted">{c.hint}</span>
            </li>
          ))}
        </ul>
      )}
      <form
        className={cn(
          'rounded-composer border border-line bg-composer shadow-composer transition-colors duration-(--duration) focus-within:border-edge',
          inline ? 'flex items-end gap-2 py-1.5 pr-1.5 pl-3' : 'px-3 pt-2.5 pb-2',
          dragging && 'border-thread',
        )}
        onDragOver={(e) => {
          if (!attach || !e.dataTransfer.types.includes('Files')) return
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          if (!attach || !e.dataTransfer.files.length) return
          e.preventDefault()
          setDragging(false)
          attach.onFiles([...e.dataTransfer.files])
        }}
        onSubmit={(e) => {
          e.preventDefault()
          if (canSubmit && !busy) onSubmit()
        }}
      >
        {/* Phones: the app logos get their own row on top, so nothing stacks (owner, 6 Dec 2026). */}
        {platforms && !wide && (
          <div className="px-1 pb-1">
            <PlatformChips {...platforms} />
          </div>
        )}
        {/* One wrapper either way, so the box is never remounted (and the keyboard stays up)
            when the buttons move. */}
        <div className={cn(oneLine && 'flex flex-wrap items-end gap-1')}>
          <textarea
            ref={box}
            id={boxId}
            // Ctrl/⌘+J finds the page's message box by this (CommandBar, FR-51).
            data-composer
            aria-label={label}
            value={value}
            rows={wide ? rows : 1}
            maxLength={maxLength}
            // A textarea can't take the combobox role (audit P3-4). It stays a text box that
            // points at the / command list and announces the highlighted command.
            aria-controls={showCommands ? listId : undefined}
            aria-autocomplete={commands.length ? 'list' : undefined}
            aria-activedescendant={
              showCommands && current ? `${listId}-${current.name}` : undefined
            }
            onChange={(e) => {
              onChange(e.target.value)
              setHideCommands(false)
              setActive(0)
            }}
            onPaste={(e) => {
              if (!attach || !e.clipboardData.files.length) return
              e.preventDefault() // a pasted screenshot is a file, not text
              attach.onFiles([...e.clipboardData.files])
            }}
            onKeyDown={(e) => {
              if (showCommands) {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault()
                  const step = e.key === 'ArrowDown' ? 1 : -1
                  setActive((a) => (a + step + matches.length) % matches.length)
                  return
                }
                if ((e.key === 'Enter' && !e.shiftKey) || e.key === 'Tab') {
                  e.preventDefault()
                  if (current) run(current)
                  return
                }
                if (e.key === 'Escape') {
                  e.preventDefault()
                  setHideCommands(true)
                  return
                }
              }
              // Enter sends; Shift+Enter is a new line; never mid-way through IME input.
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                if (canSubmit && !busy) onSubmit()
              }
            }}
            placeholder={placeholder}
            className={cn(
              'block max-h-[40vh] w-full resize-none bg-transparent px-2 py-1.5 text-md leading-writing outline-none [field-sizing:content] placeholder:text-muted',
              oneLine && 'my-0.5 w-auto min-w-0 flex-1',
            )}
          />
          {attach && attach.items.length > 0 && (
            <ul aria-label="Files" className="flex flex-wrap gap-2 px-2 pt-2">
              {attach.items.map((f) => (
                <FileChip key={f.meta.id} file={f} onRemove={() => attach.onRemove(f.meta.id)} />
              ))}
            </ul>
          )}
          {attach?.note && (
            <p
              role="status"
              className={cn('px-2 pt-1.5 text-xs text-muted', oneLine && 'order-last basis-full')}
            >
              {attach.note}
            </p>
          )}
          {voiceNote && (
            <p
              role="status"
              className={cn('px-2 pt-1.5 text-xs text-signal', oneLine && 'order-last basis-full')}
            >
              {voiceNote}
            </p>
          )}
          <div
            className={cn('flex items-center gap-1.5', inline || oneLine ? 'flex-none' : 'mt-1')}
          >
            {platforms && wide && <PlatformChips {...platforms} />}
            <div className="ml-auto flex items-center gap-1">
              {voice && (
                <MicButton
                  // What was said joins what's already typed, for you to check and edit.
                  onText={(said) => onChange(value.trim() ? `${value.trimEnd()} ${said}` : said)}
                  onNote={setVoiceNote}
                />
              )}
              {attach && (
                <>
                  <input
                    ref={picker}
                    type="file"
                    multiple
                    accept={ACCEPT}
                    hidden
                    data-testid="file-picker"
                    onChange={(e) => {
                      if (e.target.files?.length) attach.onFiles([...e.target.files])
                      e.target.value = '' // the same file can be picked again after ✕
                    }}
                  />
                  <Tooltip content={attach.label ?? 'Add files'}>
                    <button
                      type="button"
                      aria-label={attach.label ?? 'Add files'}
                      onClick={() => picker.current?.click()}
                      className={iconButton}
                    >
                      <Icon name="paperclip" />
                    </button>
                  </Tooltip>
                </>
              )}
              {options && (
                <DropdownMenu>
                  <Tooltip content="Options">
                    <DropdownMenuTrigger aria-label="Options" className={iconButton}>
                      <Icon name="sliders" />
                    </DropdownMenuTrigger>
                  </Tooltip>
                  <DropdownMenuContent align="end" className="min-w-56">
                    {options}
                  </DropdownMenuContent>
                </DropdownMenu>
              )}
              {busy && onStop ? (
                <Tooltip content="Stop waiting">
                  <button
                    type="button"
                    onClick={onStop}
                    aria-label="Stop"
                    className="grid size-10 flex-none place-items-center rounded-full bg-primary text-on-primary"
                  >
                    <Icon name="stop" className="size-4 fill-current" />
                  </button>
                </Tooltip>
              ) : showSendLabel && !oneLine ? (
                // The new chat's main action says what it writes; aria-disabled (not disabled)
                // keeps it focusable, so its tooltip still explains Enter.
                <Tooltip
                  content={
                    <>
                      {sendLabel}
                      <Kbd>Enter</Kbd>
                    </>
                  }
                >
                  <button
                    type="submit"
                    aria-label={shortSendLabel ? sendLabel : undefined}
                    aria-disabled={!canSubmit || busy}
                    aria-busy={busy}
                    className={cn(
                      'inline-flex min-h-10 flex-none items-center gap-2 rounded-full bg-primary pr-3 pl-4 text-sm font-semibold text-on-primary transition-opacity duration-(--duration) ease-(--ease) hover:opacity-90',
                      (!canSubmit || busy) && 'cursor-not-allowed opacity-40 hover:opacity-40',
                    )}
                  >
                    {shortSendLabel ? (
                      <>
                        <span aria-hidden="true" className="sm:hidden">
                          {shortSendLabel}
                        </span>
                        <span aria-hidden="true" className="hidden sm:inline">
                          {sendLabel}
                        </span>
                      </>
                    ) : (
                      sendLabel
                    )}
                    {busy ? <Spinner /> : <Icon name="arrow-up" className="size-4" />}
                  </button>
                </Tooltip>
              ) : (
                <Tooltip
                  content={
                    <>
                      {sendLabel}
                      <Kbd>Enter</Kbd>
                    </>
                  }
                >
                  <button
                    type="submit"
                    aria-label={sendLabel}
                    aria-disabled={!canSubmit || busy}
                    className={cn(
                      'grid size-10 flex-none place-items-center rounded-full bg-primary text-on-primary transition-opacity duration-(--duration)',
                      (!canSubmit || busy) && 'cursor-not-allowed opacity-30',
                    )}
                  >
                    <Icon name="arrow-up" />
                  </button>
                </Tooltip>
              )}
            </div>
          </div>
        </div>
        {footer && <div className="px-2 pt-1 pb-0.5 text-xs text-muted">{footer}</div>}
      </form>
    </div>
  )
}

/** One picked file: a thumbnail (or what kind it is), its name and ✕. */
export function FileChip({ file, onRemove }: { file: Picked; onRemove?: () => void }) {
  const { meta, url } = file
  return (
    <li className="flex h-12 max-w-56 items-center gap-2 rounded-control border border-line bg-surface py-1 pr-1 pl-1 text-xs">
      {url ? (
        <img src={url} alt="" className="size-10 flex-none rounded-control object-cover" />
      ) : (
        <span className="grid size-10 flex-none place-items-center rounded-control bg-sunken text-muted">
          <Icon name={meta.kind === 'video' ? 'video' : 'file'} className="size-4" />
        </span>
      )}
      <span className="min-w-0 truncate">{meta.file_name}</span>
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${meta.file_name}`}
          className="grid size-7 flex-none place-items-center rounded-full text-muted hover:bg-sunken hover:text-ink"
        >
          <Icon name="x" className="size-4" />
        </button>
      )}
    </li>
  )
}

/** X / LinkedIn / Telegram toggles inside the box; remembers nothing itself. */
const PICKED: Record<Platform, string> = {
  x: 'bg-sunken',
  linkedin: 'bg-linkedin/15',
  telegram: 'bg-telegram/15',
}

export function PlatformChips({
  value,
  onChange,
}: {
  value: Platform[]
  onChange: (p: Platform[]) => void
}) {
  return (
    <div role="group" aria-label="Write for" className="flex flex-wrap items-center gap-1.5">
      {PLATFORMS.map((p) => {
        const on = value.includes(p)
        return (
          <Tooltip key={p} content={LABEL[p]}>
            {/* The logo is the name (DESIGN.md §5): full colour when on; off, a softer grey logo
                in a dashed ring, so it reads "tap to add", not "disabled" (7 Dec 2026). A picked
                one carries a small check badge, so "on" never rests on colour alone (WCAG 1.4.1;
                16 Dec 2026, critique F12: the 4px dot under it was easy to miss). */}
            <button
              type="button"
              aria-pressed={on}
              aria-label={LABEL[p]}
              onClick={() => onChange(on ? value.filter((x) => x !== p) : [...value, p])}
              // The fade sits on the logo, not the button: a filter on the button would fade
              // its focus ring too.
              className={cn(
                'group relative grid size-9 place-items-center rounded-full transition-colors duration-(--duration) ease-(--ease)',
                // A soft wash of the app's own colour when it's picked (owner, 6 Dec 2026).
                on ? PICKED[p] : 'border border-dashed border-edge/50 hover:bg-sunken',
              )}
            >
              <PlatformMark
                platform={p}
                className={cn(
                  'size-5 transition-[opacity,filter] duration-(--duration) ease-(--ease)',
                  on ? 'opacity-100' : 'opacity-60 grayscale group-hover:opacity-90',
                )}
              />
              <span
                aria-hidden="true"
                className={cn(
                  'absolute -top-0.5 -right-0.5 grid size-4 place-items-center rounded-full bg-ink text-paper ring-2 ring-surface',
                  'transition-[opacity,scale] duration-(--duration) ease-(--ease) motion-reduce:transition-opacity',
                  on ? 'scale-100 opacity-100' : 'scale-50 opacity-0',
                )}
              >
                <Icon name="check" className="size-3" />
              </span>
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}
