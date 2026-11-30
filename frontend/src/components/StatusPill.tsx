import type { DraftStatus } from '../api/types'
import { STATUS_LABEL } from '../lib/platforms'
import { successPill } from '../lib/ui'
import { cn } from '../lib/utils'
import { Icon } from './Icon'

/**
 * A draft's status in words (DESIGN.md §6 StatusBadge): Approved and Posted are things that
 * went well, so they're a soft green pill with a check (30 Nov 2026); Draft and Discarded stay
 * neutral. Never colour alone: the word and the icon say it too.
 */
export function StatusPill({ status, className }: { status: DraftStatus; className?: string }) {
  const good = status === 'approved' || status === 'published'
  return (
    <span
      className={cn(
        good
          ? successPill
          : 'inline-flex flex-none items-center gap-1 rounded-full bg-sunken px-2 py-0.5 text-xs text-muted',
        className,
      )}
    >
      {good && <Icon name="check" className="size-3" />}
      {STATUS_LABEL[status]}
    </span>
  )
}

/** A one-line confirmation ("Copied.", "Posted to …", "Saved."): green, with a check. */
export function Confirmed({
  children,
  className,
}: {
  children: React.ReactNode
  className?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-1 text-success', className)}>
      <Icon name="check" className="size-3.5 flex-none" />
      {children}
    </span>
  )
}
