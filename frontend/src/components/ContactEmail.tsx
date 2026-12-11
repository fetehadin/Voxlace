import { useId, useState, type ReactNode } from 'react'
import { useContact } from '../api/contact'
import { ApiError } from '../api/client'
import { field, primary, secondary } from '../lib/ui'
import { cn } from '../lib/utils'
import { ErrorNote } from './ErrorNote'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from './ui/dialog'

export const CONTACT_EMAIL = 'voxlacesupport@gmail.com'

/**
 * Contact without leaving the page (owner, 11 Dec 2026): a click opens a short form whose
 * message reaches the support inbox through Resend, with the sender's address to reply to,
 * so no mail app opens and nothing asks for a login. If the form can't send, it offers to
 * copy the address. Without JavaScript it's a plain mailto link.
 */
export function ContactEmail({
  children,
  className,
}: {
  children?: ReactNode
  className?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <a
        href={`mailto:${CONTACT_EMAIL}`}
        onClick={(e) => {
          e.preventDefault()
          setOpen(true)
        }}
        className={className}
      >
        {children ?? CONTACT_EMAIL}
      </a>
      <Dialog open={open} onOpenChange={setOpen}>
        {/* Mounted only while open, so pages rendered at build time need no data layer. */}
        {open && <ContactForm />}
      </Dialog>
    </>
  )
}

function ContactForm() {
  const send = useContact()
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no')
  const emailId = useId()
  const messageId = useId()
  const unavailable = send.error instanceof ApiError && send.error.code === 'contact_unavailable'

  function copy() {
    navigator.clipboard
      ?.writeText(CONTACT_EMAIL)
      .then(() => setCopied('yes'))
      .catch(() => setCopied('failed'))
    if (!navigator.clipboard) setCopied('failed')
  }

  return (
    <DialogContent>
      <DialogTitle>Contact us</DialogTitle>
      {send.isSuccess ? (
        <>
          <DialogDescription>Sent. We'll reply to {email.trim()}.</DialogDescription>
          <DialogFooter>
            <DialogClose className={primary}>Close</DialogClose>
          </DialogFooter>
        </>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (email.trim() && message.trim())
              send.mutate({ email: email.trim(), message: message.trim() })
          }}
        >
          <DialogDescription>A question, a bug or an idea. We answer by email.</DialogDescription>
          <label htmlFor={emailId} className="mt-4 mb-1 block text-sm font-semibold">
            Your email
          </label>
          <input
            id={emailId}
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={field}
          />
          <label htmlFor={messageId} className="mt-3 mb-1 block text-sm font-semibold">
            Message
          </label>
          <textarea
            id={messageId}
            required
            rows={5}
            maxLength={4000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className={cn(field, 'py-2')}
          />
          {send.error && (
            <ErrorNote className="mt-3">
              {send.error.message}
              {unavailable && (
                <>
                  {' '}
                  <button type="button" onClick={copy} className="underline underline-offset-4">
                    {copied === 'yes'
                      ? `Copied ${CONTACT_EMAIL}`
                      : copied === 'failed'
                        ? CONTACT_EMAIL
                        : 'Copy our address instead'}
                  </button>
                </>
              )}
            </ErrorNote>
          )}
          <DialogFooter>
            <DialogClose className={secondary}>Cancel</DialogClose>
            <button
              type="submit"
              disabled={send.isPending || !email.trim() || !message.trim()}
              className={primary}
            >
              {send.isPending ? 'Sending…' : 'Send message'}
            </button>
          </DialogFooter>
        </form>
      )}
    </DialogContent>
  )
}
