import { useEffect, useRef, useState } from 'react'

export const MAX_SECONDS = 120 // FR-60: up to 2 minutes

/** Can this browser record? (Not in tests or old browsers: then there's no mic button.) */
export const canRecord = () =>
  typeof window !== 'undefined' &&
  typeof window.MediaRecorder !== 'undefined' &&
  Boolean(navigator.mediaDevices?.getUserMedia)

/**
 * The microphone, for voice input (FR-60). `start()` asks for the mic and records; it stops
 * by itself at 2:00. `stop()` hands the recording to `onDone`. Nothing is kept: the audio
 * lives in memory until it's sent.
 */
export function useRecorder(onDone: (audio: Blob) => void, onError: (message: string) => void) {
  const [seconds, setSeconds] = useState<number | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  const done = useRef(onDone)
  done.current = onDone
  const failed = useRef(onError)
  failed.current = onError

  function cleanUp() {
    if (timer.current) clearInterval(timer.current)
    timer.current = null
    recorder.current?.stream.getTracks().forEach((t) => t.stop()) // the mic light goes off
    recorder.current = null
    setSeconds(null)
  }

  async function start() {
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      failed.current('Allow the microphone in your browser to speak instead of typing.')
      return
    }
    const chunks: Blob[] = []
    const rec = new MediaRecorder(stream)
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    rec.onstop = () => {
      const audio = new Blob(chunks, { type: rec.mimeType || 'audio/webm' })
      cleanUp()
      if (audio.size) done.current(audio)
    }
    recorder.current = rec
    rec.start()
    setSeconds(0)
    timer.current = setInterval(() => {
      setSeconds((s) => {
        const next = (s ?? 0) + 1
        if (next >= MAX_SECONDS) recorder.current?.stop()
        return next
      })
    }, 1000)
  }

  const stop = () => recorder.current?.state === 'recording' && recorder.current.stop()

  // Leaving the page mid-recording: let go of the mic, send nothing.
  useEffect(
    () => () => {
      if (recorder.current) recorder.current.onstop = null
      cleanUp()
    },
    [],
  )

  return { recording: seconds !== null, seconds: seconds ?? 0, start, stop }
}
