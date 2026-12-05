import { useTranscribe } from '../api/transcribe'
import { iconButton } from '../lib/ui'
import { canRecord, MAX_SECONDS, useRecorder } from '../lib/useRecorder'
import { Icon } from './Icon'
import { Spinner } from './Spinner'
import { Tooltip } from './ui/tooltip'

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

/**
 * Speak instead of typing (FR-60). Press to record, press again to stop (it stops by itself at
 * 2:00); the words land in the box to check and edit. Nothing is sent or drafted until you
 * press the box's own button. The recording isn't kept.
 */
export function MicButton({
  onText,
  onNote,
}: {
  onText: (text: string) => void
  onNote: (note: string | null) => void
}) {
  const transcribe = useTranscribe()
  const rec = useRecorder((audio) => {
    onNote(null)
    transcribe.mutate(audio, {
      onSuccess: (t) => {
        if (t.text.trim()) onText(t.text.trim())
        onNote(t.text.trim() ? t.note : 'Nothing was heard. Try again a little closer.')
      },
      onError: (e) => onNote(e.message),
    })
  }, onNote)
  if (!canRecord()) return null

  if (transcribe.isPending)
    return (
      <span role="status" className="flex items-center gap-1.5 px-2 text-xs text-muted">
        <Spinner className="size-4" />
        Writing it down…
      </span>
    )

  if (rec.recording)
    return (
      <Tooltip content="Stop and write it down">
        <button
          type="button"
          onClick={rec.stop}
          aria-label={`Stop recording, ${clock(rec.seconds)} of ${clock(MAX_SECONDS)}`}
          className="inline-flex min-h-10 items-center gap-2 rounded-full bg-sunken px-3 text-sm tabular-nums"
        >
          <span aria-hidden="true" className="size-2 rounded-full bg-signal" />
          {clock(rec.seconds)}
          <Icon name="stop" className="size-4 fill-current" />
        </button>
      </Tooltip>
    )

  return (
    <Tooltip content="Speak instead of typing">
      <button
        type="button"
        onClick={() => {
          onNote(null)
          void rec.start()
        }}
        aria-label="Speak instead of typing"
        className={iconButton}
      >
        <Icon name="mic" />
      </button>
    </Tooltip>
  )
}
