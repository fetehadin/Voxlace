import { useEffect, useState } from 'react'
import { ErrorNote } from '../../components/ErrorNote'
import { useLocation, useNavigate } from 'react-router'
import { useZone } from '../../api/me'
import { useProfile } from '../../api/profile'
import { useCreateThread, useThreads } from '../../api/threads'
import type { Platform } from '../../api/types'
import { type Command, Composer } from '../../components/Composer'
import { PlatformMark } from '../../components/PlatformMark'
import { DropdownMenuItem, DropdownMenuSeparator } from '../../components/ui/dropdown-menu'
import { savedPlatforms, savePlatforms } from '../../lib/platformChoice'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { starterLabel, startersFor } from '../../lib/starters'
import { dateIn } from '../../lib/time'
import { chip } from '../../lib/ui'
import { RecentActivity } from './RecentActivity'

const BOX = 'new-chat-box'

/**
 * A new chat, and the first run (DESIGN.md §4.1, §4.5, FR-6, FR-46): "Every day has a story." Enter writes drafts for
 * the platforms picked in the box, straight away; Options → "Save as a check-in" only saves
 * it. A failure keeps the text exactly where it was (NFR-4).
 */
export function NewChatPage() {
  // The welcome's last step may hand over a suggested first topic.
  const location = useLocation()
  const handed = (location.state as { text?: string } | null)?.text
  const [text, setText] = useState(handed ?? '')
  const [platforms, setPlatforms] = useState<Platform[]>(savedPlatforms)
  const profession = useProfile().data?.discipline
  const threads = useThreads().data?.items
  const zone = useZone()
  const create = useCreateThread()
  const navigate = useNavigate()
  const empty = !text.trim()
  const firstTime = threads !== undefined && threads.length === 0

  function start(write: Platform[] | null) {
    if (empty || create.isPending) return
    if (write) savePlatforms(write)
    create.mutate(
      { text: text.trim(), day: dateIn(new Date(), zone) },
      // The chat writes the drafts as it opens: no second "which platforms?" step.
      { onSuccess: (t) => navigate(`/chat/${t.id}`, { state: write ? { write } : null }) },
    )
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

  const sendLabel =
    platforms.length === 1
      ? `Write a ${LABEL[platforms[0]]} draft`
      : platforms.length > 1
        ? `Write ${platforms.length} drafts`
        : 'Write drafts'

  return (
    <div className="mx-auto max-w-column px-4 pt-10 pb-16 md:px-6 md:pt-[18vh]">
      <h1 className="text-center text-2xl font-semibold tracking-tight text-balance">
        Every day has a story.
      </h1>
      <p className="mt-2 text-center text-balance text-muted">
        Let's turn yours into something worth sharing.
      </p>
      <div className="mt-8">
        <label htmlFor={BOX} className="sr-only">
          What happened today?
        </label>
        <Composer
          id={BOX}
          value={text}
          onChange={setText}
          onSubmit={() => start(platforms)}
          canSubmit={!empty && platforms.length > 0}
          busy={create.isPending}
          placeholder="Tell Voxlace what happened today…"
          sendLabel={sendLabel}
          showSendLabel
          shortSendLabel="Write"
          platforms={{ value: platforms, onChange: setPlatforms }}
          commands={commands}
          menu="below"
          rows={2}
          footer={
            platforms.length ? (
              <>
                For {LIST.format(platforms.map((p) => LABEL[p]))}
                <span className="hidden md:inline">
                  {' '}
                  · Shift+Enter for a new line · / for commands
                </span>
              </>
            ) : (
              <span className="text-signal">Pick at least one platform.</span>
            )
          }
          options={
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
          }
        />
      </div>
      {create.isPending && (
        <p aria-live="polite" className="mt-3 text-center text-sm text-muted">
          Saving your check-in…
        </p>
      )}
      {create.error && (
        <ErrorNote className="mt-3">{create.error.message} Your text is still here.</ErrorNote>
      )}
      {firstTime && empty && (
        <p className="mt-4 text-center text-sm text-muted">
          One line is enough. You'll get a draft to edit in seconds.
        </p>
      )}
      {empty && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {startersFor(profession).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => {
                setText(s)
                document.getElementById(BOX)?.focus()
              }}
              className={chip}
            >
              {starterLabel(s)}
            </button>
          ))}
        </div>
      )}
      <RecentActivity />
    </div>
  )
}

/** "X, LinkedIn and Telegram". */
const LIST = new Intl.ListFormat('en', { type: 'conjunction' })
