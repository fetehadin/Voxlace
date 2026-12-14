/**
 * The one chip (DESIGN.md §6, audit P2-2, 14 Dec 2026): platforms, quick changes, starters,
 * filters, audiences and reminder days. It replaces the `chip` / `chipOn` recipes and the
 * Profile page's own Chip, so a choice looks the same everywhere.
 *
 * - `on`: give it for a chip that toggles; it sets aria-pressed, and an on chip is filled.
 *   Leave it out for a chip that just does something (a starter that fills the box).
 * - `size`: sm (36px, the default) or md (40px, the Profile forms).
 * - A chip that is a link (a filter tab) uses `chipVariants()` on the link instead, with
 *   aria-current, not aria-pressed.
 */
import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

export const chipVariants = cva(
  'inline-flex items-center justify-center gap-1.5 rounded-full border border-line text-sm transition-[color,background-color,border-color,scale] duration-(--duration) ease-(--ease) hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.97] disabled:active:scale-100',
  {
    variants: {
      on: {
        true: 'border-primary bg-primary text-on-primary hover:bg-primary',
        false: '',
      },
      size: {
        sm: 'min-h-9 px-3',
        md: 'min-h-10 px-4',
      },
    },
    defaultVariants: { on: false, size: 'sm' },
  },
)

export type ChipProps = Omit<React.ComponentProps<'button'>, 'aria-pressed'> &
  VariantProps<typeof chipVariants>

export function Chip({ on, size, className, ...props }: ChipProps) {
  return (
    <button
      type="button"
      data-slot="chip"
      aria-pressed={on ?? undefined}
      className={cn(chipVariants({ on, size }), className)}
      {...props}
    />
  )
}
