import { useEffect, useState, type ReactNode } from 'react'
import { cn } from '../lib/utils'

export const CONTACT_EMAIL = 'voxlacesupport@gmail.com'

/**
 * Contact without leaving the page (owner, 11 Dec 2026): a click copies the support address
 * and says so in place, instead of opening whatever mail app the browser picks (and its login).
 * If the browser won't copy, the address shows so it can be selected. Without JavaScript it's
 * a plain mailto link.
 */
export function ContactEmail({
  children,
  className,
}: {
  children?: ReactNode
  className?: string
}) {
  const [state, setState] = useState<'idle' | 'copied' | 'shown'>('idle')
  useEffect(() => {
    if (state !== 'copied') return
    const t = setTimeout(() => setState('idle'), 4000)
    return () => clearTimeout(t)
  }, [state])

  return (
    <a
      href={`mailto:${CONTACT_EMAIL}`}
      onClick={(e) => {
        e.preventDefault()
        navigator.clipboard
          ?.writeText(CONTACT_EMAIL)
          .then(() => setState('copied'))
          .catch(() => setState('shown'))
        if (!navigator.clipboard) setState('shown')
      }}
      className={cn('select-text', className)}
    >
      <span aria-live="polite">
        {state === 'copied'
          ? `Copied ${CONTACT_EMAIL}`
          : state === 'shown'
            ? CONTACT_EMAIL
            : (children ?? CONTACT_EMAIL)}
      </span>
    </a>
  )
}
