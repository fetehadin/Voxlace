import type { ReactNode } from 'react'
import { alert } from '../lib/ui'
import { cn } from '../lib/utils'
import { Icon } from './Icon'

/**
 * An error message (DESIGN.md §7, 30 Nov 2026): a soft red box with a warning icon and red
 * text, so an error reads as one at a glance and never by colour alone. Announced at once
 * (role="alert"). `className` keeps the spot's own spacing.
 */
export function ErrorNote({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <p role="alert" className={cn(alert, className)}>
      <Icon name="alert" className="mt-0.5 size-4 flex-none" />
      <span className="min-w-0">{children}</span>
    </p>
  )
}
