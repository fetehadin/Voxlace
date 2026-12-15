import type { ReactNode } from 'react'
import { alert } from '../lib/ui'
import { cn } from '../lib/utils'
import { Button } from './ui/button'
import { Icon } from './Icon'

/**
 * An error message (DESIGN.md §7, 30 Nov 2026): a soft red box with a warning icon and red
 * text, so an error reads as one at a glance and never by colour alone. Announced at once
 * (role="alert"). `className` keeps the spot's own spacing.
 *
 * `onRetry` adds a "Try again" button that repeats exactly what failed: give it only when a
 * retry can work (`retryIf` in api/client: the AI was busy, the connection dropped).
 */
export function ErrorNote({
  children,
  className,
  onRetry,
}: {
  children: ReactNode
  className?: string
  onRetry?: () => void
}) {
  return (
    <p role="alert" className={cn(alert, 'flex-wrap', className)}>
      <Icon name="alert" className="mt-0.5 size-4 flex-none" />
      <span className="min-w-0 flex-1">{children}</span>
      {onRetry && (
        <Button size="sm" onClick={onRetry} className="text-ink">
          Try again
        </Button>
      )}
    </p>
  )
}
