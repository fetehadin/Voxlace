import { useMutation } from '@tanstack/react-query'
import { api } from './client'

/** POST /transcribe (FR-60): a recording in, the words back to edit. The audio isn't kept. */
export type Transcript = { text: string; note: string | null }

export const useTranscribe = () =>
  useMutation({
    mutationFn: (audio: Blob) => {
      const body = new FormData()
      const ext = audio.type.includes('mp4') ? 'm4a' : audio.type.includes('ogg') ? 'ogg' : 'webm'
      body.append('file', audio, `voice.${ext}`)
      return api<Transcript>('/transcribe', { method: 'POST', body })
    },
  })
