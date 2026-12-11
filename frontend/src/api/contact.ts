import { useMutation } from '@tanstack/react-query'
import { api, json } from './client'

/** POST /contact (no login): a message to support, sent through Resend (docs/API.md). */
export function useContact() {
  return useMutation({
    mutationFn: (body: { email: string; message: string; name?: string }) =>
      api<{ sent: boolean }>('/contact', json('POST', body)),
  })
}
