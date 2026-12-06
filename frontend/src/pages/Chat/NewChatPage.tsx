import { useEffect, useState } from 'react'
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
import { DropdownMenuItem, DropdownMenuSeparator } from '../../components/ui/dropdown-menu'
import { holdForThread, release } from '../../lib/attachments'
import { savedPlatforms, savePlatforms } from '../../lib/platformChoice'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { starterLabel, startersFor } from '../../lib/starters'
import { dateIn, formatDay } from '../../lib/time'
import { usePickedFiles } from '../../lib/usePickedFiles'
import { chip } from '../../lib/ui'
import { useMedia } from '../../lib/useMedia'
import { useScrollFade } from '../../lib/useScrollFade'
import { cn } from '../../lib/utils'
import { RecentActivity } from './RecentActivity'

const BOX = 'new-chat-box'

/**
 * A new chat, and the first run (DESIGN.md §4.1, §4.5, FR-6, FR-46): "Every day has a story." Enter writes drafts for
 * the platforms picked in the box, straight away; with no app picked, "Save note" only saves
 * it (also Options → "Save as a check-in" on wide screens). A failure keeps the text exactly where it was (NFR-4).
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

  function start(write: Platform[] | null) {
    if (empty || create.isPending) return
    if (write) savePlatforms(write)
    create.mutate(
      { text: text.trim(), day: dateIn(new Date(), zone) },
      // The chat writes the drafts as it opens: no second "which platforms?" step. Picked
      // files wait under the chat until its drafts arrive (FR-58).
      {
        onSuccess: async (t) => {
          const ids = files.picked.map((f) => f.meta.id)
          if (write) await holdForThread(t.id, ids)
          else await release(ids) // saved as a check-in: no draft to carry them
          files.clear()
          navigate(`/chat/${t.id}`, { state: write ? { write } : null })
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
    { name: 'save', hint: 'Save as a check-in, no drafts', run: () => start(null) },
  ]

  // Used once: drop it from history, so Back or a reload doesn't suggest it again.
  useEffect(() => {
    if (handed) navigate(location.pathname, { replace: true, state: null })
  }, [handed, location.pathname, navigate])

  // No app picked: the button saves the note as a check-in, with no drafts (owner, 6 Dec 2026;
  // it replaces Options → "Save as a check-in" on phones).
  const noApps = platforms.length === 0
  const sendLabel =
    platforms.length === 1
      ? `Write a ${LABEL[platforms[0]]} draft`
      : platforms.length > 1
        ? `Write ${platforms.length} drafts`
        : 'Save note'

  const heading = (
    <>
      <h1 className="text-center text-2xl font-semibold tracking-tight text-balance">
        Every day has a story.
      </h1>
      <p className="mt-2 text-center text-balance text-muted">
        Let's turn yours into something worth sharing.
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
        onSubmit={() => start(noApps ? null : platforms)}
        canSubmit={!empty}
        busy={create.isPending}
        placeholder={wide ? 'Tell Voxlace what happened today…' : 'What happened today?'}
        sendLabel={sendLabel}
        showSendLabel
        shortSendLabel={noApps ? undefined : 'Write'}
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
        footer={noApps ? 'No app picked: your note is saved for later, with no drafts.' : undefined}
        // Phones keep the box bare: no Options (owner, 6 Dec 2026). Past check-ins is in the
        // ☰ menu and each app's voice in Profile.
        options={
          wide && (
            <>
              <DropdownMenuItem disabled={empty} onSelect={() => start(null)}>
                Save as a check-in, no drafts
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => navigate('/checkins')}>
                Past check-ins
              </DropdownMenuItem>
              <DropdownMenuSeparator />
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
      disabled={idea.isPending || noApps}
      className={cn(chip, 'flex-none')}
    >
      <Icon name="sparkle" className="size-4 text-thread" />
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
      {idea.error && <ErrorNote>{idea.error.message}</ErrorNote>}
    </>
  )

  // Phones (owner, 6 Dec 2026): the heading in the middle, the box at the bottom where the
  // thumb is, one row of idea buttons you swipe sideways just above it. No recent drafts and
  // no Options; your chats and Past check-ins are in the ☰ menu.
  if (!wide)
    return (
      <div className="flex min-h-[calc(100dvh-7.5rem)] flex-col px-3 pb-3">
        <div className="flex flex-1 flex-col justify-center px-4 py-8">
          {empty && heading}
          {firstTime && empty && (
            <p className="mt-4 text-center text-sm text-muted">
              One line is enough. You'll get a draft to edit in seconds.
            </p>
          )}
        </div>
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
      {firstTime && empty && (
        <p className="mt-4 text-center text-sm text-muted">
          One line is enough. You'll get a draft to edit in seconds.
        </p>
      )}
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
      <RecentActivity />
    </div>
  )
}
