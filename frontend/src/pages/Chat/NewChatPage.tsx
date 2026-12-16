import { useEffect, useState } from 'react'
import { retryIf } from '../../api/client'
import { ErrorNote } from '../../components/ErrorNote'
import { useLocation, useNavigate } from 'react-router'
import { githubDayText, useGitHubRecent } from '../../api/github'
import { useStarters, useWriteIdea } from '../../api/ideas'
import { useZone } from '../../api/me'
import { useProfile } from '../../api/profile'
import { useCreateThread, useThreads } from '../../api/threads'
import type { Platform } from '../../api/types'
import { type Command, Composer } from '../../components/Composer'
import { Icon } from '../../components/Icon'
import { PlatformMark } from '../../components/PlatformMark'
import { DropdownMenuItem } from '../../components/ui/dropdown-menu'
import { holdForThread } from '../../lib/attachments'
import { savedPlatforms, savePlatforms } from '../../lib/platformChoice'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { starterLabel, startersFor } from '../../lib/starters'
import { dateIn, formatDay } from '../../lib/time'
import { usePickedFiles } from '../../lib/usePickedFiles'
import { chip } from '../../lib/ui'
import { useMedia } from '../../lib/useMedia'
import { useScrollFade } from '../../lib/useScrollFade'
import { cn } from '../../lib/utils'

const BOX = 'new-chat-box'

/**
 * A new chat, and the first run (DESIGN.md §4.1, §4.5, FR-6, FR-46): "Every day has a story." Enter writes drafts for
 * the platforms picked in the box, straight away. With no app picked, or after "/save", the
 * button saves the text as the day's check-in in a new chat, with no drafts yet (owner, 11 Dec
 * 2026; FR-6). A failure keeps the text exactly where it was (NFR-4).
 */
export function NewChatPage() {
  // The welcome's last step may hand over a suggested first topic.
  const location = useLocation()
  const handed = (location.state as { text?: string } | null)?.text
  const [text, setText] = useState(handed ?? '')
  const [platforms, setPlatforms] = useState<Platform[]>(savedPlatforms)
  const profession = useProfile().data?.discipline
  const latest = useGitHubRecent().data?.[0]
  const ideas = useStarters().data?.chips ?? []
  const idea = useWriteIdea()
  const threads = useThreads().data?.items
  const zone = useZone()
  const create = useCreateThread()
  const files = usePickedFiles()
  const navigate = useNavigate()
  const empty = !text.trim()
  const wide = useMedia('(min-width: 768px)')
  const fade = useScrollFade<HTMLDivElement>()
  const firstTime = threads !== undefined && threads.length === 0

  // "/save what I did" saves without drafts, whatever is picked.
  const saveCommand = /^\/save(\s+|$)/i.exec(text)
  const body = saveCommand ? text.slice(saveCommand[0].length).trim() : text.trim()

  function start(picked: Platform[]) {
    if (!body || create.isPending) return
    const write = saveCommand ? [] : picked
    if (write.length) savePlatforms(write)
    create.mutate(
      { text: body, day: dateIn(new Date(), zone) },
      // The chat writes the drafts as it opens: no second "which platforms?" step. Picked
      // files wait under the chat until its drafts arrive (FR-58).
      {
        onSuccess: async (t) => {
          await holdForThread(
            t.id,
            files.picked.map((f) => f.meta.id),
          )
          files.clear()
          // Saved only: the chat opens on its check-in, with Write drafts ready.
          navigate(`/chat/${t.id}`, write.length ? { state: { write } } : undefined)
        },
      },
    )
  }

  /** FR-61: one tap, one idea post for the picked platforms, in a new chat. */
  function writeIdea(starter: string) {
    if (!platforms.length || idea.isPending) return
    savePlatforms(platforms)
    idea.mutate({ starter, platforms }, { onSuccess: (t) => navigate(`/chat/${t.id}`) })
  }

  function fill(value: string) {
    setText(value)
    document.getElementById(BOX)?.focus()
  }

  const commands: Command[] = [
    ...PLATFORMS.map((p) => ({
      name: p === 'x' ? 'x' : p,
      hint: `Write for ${LABEL[p]} only`,
      run: () => setPlatforms([p]),
    })),
    { name: 'all', hint: 'Write for every platform', run: () => setPlatforms([...PLATFORMS]) },
    { name: 'save', hint: 'Save as a check-in, no drafts yet', run: () => setText('/save ') },
  ]

  // Used once: drop it from history, so Back or a reload doesn't suggest it again.
  useEffect(() => {
    if (handed) navigate(location.pathname, { replace: true, state: null })
  }, [handed, location.pathname, navigate])

  // No app picked (or "/save"): the button saves a check-in instead (owner, 11 Dec 2026).
  const saving = platforms.length === 0 || saveCommand !== null
  const sendLabel = saving
    ? 'Save check-in'
    : platforms.length === 1
      ? `Write a ${LABEL[platforms[0]]} draft`
      : `Write ${platforms.length} drafts`

  const heading = (
    <>
      <h1 className="text-center text-2xl font-semibold tracking-tight text-balance">
        Every day has a story.
      </h1>
      {/* First run (7 Dec 2026): the line under the heading says how it works, right above
          the box, instead of the motto; after the first chat the motto comes back. */}
      <p className="mt-2 text-center text-balance text-muted">
        {firstTime
          ? 'Write one line about your day. You get a draft for each app you pick. Nothing posts until you approve it.'
          : "Let's turn yours into something worth sharing."}
      </p>
    </>
  )

  const box = (
    <div className={wide ? 'mt-8' : undefined}>
      <label htmlFor={BOX} className="sr-only">
        What happened today?
      </label>
      <Composer
        id={BOX}
        value={text}
        onChange={setText}
        onSubmit={() => start(platforms)}
        canSubmit={body.length > 0}
        busy={create.isPending}
        placeholder={wide ? 'Tell Voxlace what happened today…' : 'What happened today?'}
        sendLabel={sendLabel}
        showSendLabel
        shortSendLabel={saving ? 'Save' : 'Write'}
        platforms={{ value: platforms, onChange: setPlatforms }}
        attach={{
          onFiles: (f) => void files.add(f),
          items: files.picked,
          onRemove: files.remove,
          note:
            files.note ??
            (platforms.length === 1 &&
            platforms[0] === 'x' &&
            files.picked.some((f) => f.meta.kind === 'pdf')
              ? 'X can’t post PDFs: the X draft won’t carry it.'
              : null),
          label: 'Add pictures, a video or a PDF',
        }}
        commands={commands}
        menu="below"
        voice
        rows={2}
        // The logos already say who it's for, and the tooltips give the keys (product owner,
        // 3 Dec 2026): the line under the box only speaks up when no platform is picked.
        footer={
          saveCommand
            ? 'Saves a check-in, no drafts yet.'
            : saving
              ? 'Saves a check-in. Pick X, LinkedIn or Telegram to write drafts too.'
              : undefined
        }
        // Phones keep the box bare: no Options (owner, 6 Dec 2026); each app's voice is in
        // Profile.
        options={
          wide && (
            <>
              {/* Each platform's voice and tone live in Profile → Voice & posts (FR-5, FR-26). */}
              {PLATFORMS.map((p) => (
                <DropdownMenuItem
                  key={p}
                  onSelect={() => navigate(`/profile?tab=voice&section=voice-${p}`)}
                >
                  <PlatformMark platform={p} className="size-4" />
                  Your {LABEL[p]} voice
                </DropdownMenuItem>
              ))}
            </>
          )
        }
      />
    </div>
  )

  const notes = (
    <>
      {create.isPending && (
        <p aria-live="polite" className="mt-3 text-center text-sm text-muted">
          Saving your check-in…
        </p>
      )}
      {create.error && (
        <ErrorNote className="mt-3">{create.error.message} Your text is still here.</ErrorNote>
      )}
    </>
  )

  /** FR-59, FR-61: one tap on an idea writes a post; GitHub fills the box with that day. */
  const ideaButtons = ideas.map((s) => (
    <button
      key={s.key}
      type="button"
      onClick={() => writeIdea(s.key)}
      disabled={idea.isPending || platforms.length === 0}
      className={cn(chip, 'flex-none')}
    >
      {s.label}
      <span className="sr-only">: write an idea post</span>
    </button>
  ))
  const ideaStatus = (
    <>
      {idea.isPending && (
        <p aria-live="polite" className="text-sm text-muted">
          Writing your post…
        </p>
      )}
      {idea.error && (
        <ErrorNote
          onRetry={retryIf(idea.error, () => idea.variables && writeIdea(idea.variables.starter))}
        >
          {idea.error.message}
        </ErrorNote>
      )}
    </>
  )

  // Phones (owner, 6 Dec 2026; 11 Dec: no tab bar, so the box sits on the keyboard): the
  // heading in the middle, the box at the bottom where the
  // thumb is, one row of idea buttons you swipe sideways just above it. No recent drafts and
  // no Options; your chats are in the ☰ menu.
  if (!wide)
    return (
      <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col px-3 pb-2">
        <div className="flex flex-1 flex-col justify-center px-4 py-8">{empty && heading}</div>
        {empty && (
          <div ref={fade} className="scroll-row -mx-3 mb-2 flex gap-2 px-3 pb-1">
            {latest && (
              <button
                type="button"
                onClick={() => fill(githubDayText(latest, formatDay(latest.day)))}
                className={cn(chip, 'flex-none')}
              >
                <Icon name="branch" className="size-4" />
                GitHub · {formatDay(latest.day)}
                <span className="sr-only">: write about that day's work</span>
              </button>
            )}
            {ideaButtons}
          </div>
        )}
        <div className="mb-2 text-center">{ideaStatus}</div>
        {box}
        {notes}
      </div>
    )

  return (
    <div className="mx-auto max-w-column px-4 pt-10 pb-16 md:px-6 md:pt-[18vh]">
      {heading}
      {box}
      {notes}
      {/* One quiet row (FR-59, FR-61, 5 Dec 2026): the profession's starter, then the idea
          starters (one tap writes a post); the GitHub line only when there's recent work, dated
          so old work is never called today. */}
      {empty && (
        <div className="mt-4 flex flex-col items-center gap-2">
          <div className="flex flex-wrap items-center justify-center gap-2">
            {startersFor(profession)
              .slice(0, 1)
              .map((s) => (
                <button key={s} type="button" onClick={() => fill(s)} className={chip}>
                  {starterLabel(s)}
                </button>
              ))}
            {/* A hairline, not an icon, parts "fill the box" from "write a post now". */}
            <span aria-hidden="true" className="mx-1 h-5 w-px bg-line" />
            {ideaButtons}
          </div>
          {ideaStatus}
          {latest && (
            <button
              type="button"
              onClick={() => fill(githubDayText(latest, formatDay(latest.day)))}
              className="text-sm text-muted underline-offset-4 hover:text-ink hover:underline"
              data-button
            >
              Write about your GitHub work on {formatDay(latest.day)}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
