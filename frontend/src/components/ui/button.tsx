/**
 * The one button (DESIGN.md §6, audit P2-2, 14 Dec 2026): every text button is a `Button`, so
 * the same action looks the same on every screen. The classes are the recipes that lived in
 * `lib/ui.ts` (primary, secondary, ghost, send), now one set of variants built with cva.
 *
 * - `variant`: primary (the one main action), secondary (outlined), ghost (text only),
 *   success (anything that goes out: Send now, Post to Telegram now, Retry), danger (deletes).
 * - `size`: md (40px, the default) or sm (36px, for rows and cards). Touch screens grow every
 *   control to 44px (index.css).
 * - `asChild`: render the child instead (a router `<Link>`), with the button's look. Or put
 *   `cn(buttonVariants(...))` on any element's className (cn settles the ghost padding).
 *
 * Icon-only buttons keep the `iconButton` recipe in `lib/ui.ts` (they need an aria-label).
 */
import * as React from 'react'
import { cva, type VariantProps } from 'class-variance-authority'
import { Slot } from 'radix-ui'
import { cn } from '@/lib/utils'

export const buttonVariants = cva(
  'inline-flex items-center justify-center gap-1.5 rounded-full text-sm transition-[color,background-color,border-color,opacity,scale] duration-(--duration) ease-(--ease) disabled:cursor-not-allowed',
  {
    variants: {
      variant: {
        primary:
          'bg-primary font-semibold text-on-primary hover:opacity-90 active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100',
        secondary:
          'border border-edge hover:bg-sunken active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100',
        ghost: 'text-muted hover:bg-sunken hover:text-ink disabled:opacity-50',
        // Light green, the one colour that means "this goes out" (DESIGN.md §5, 30 Nov 2026).
        // The faint border shows its edge on white.
        success:
          'border border-success/25 bg-success-soft font-semibold text-success hover:bg-success-soft-hover active:scale-[0.97] disabled:opacity-50 disabled:active:scale-100',
        danger:
          'bg-danger font-semibold text-on-primary hover:opacity-90 active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100',
      },
      size: {
        sm: 'min-h-9 px-3',
        md: 'min-h-10 px-4',
      },
    },
    // Ghost buttons have no edge, so they need less padding to line up with their text.
    compoundVariants: [
      { variant: 'ghost', size: 'md', className: 'px-3' },
      { variant: 'ghost', size: 'sm', className: 'px-2.5' },
    ],
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
)

export type ButtonProps = React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    /** Render the single child (e.g. a `<Link>`) with this button's look and props. */
    asChild?: boolean
  }

export function Button({ className, variant, size, asChild = false, ...props }: ButtonProps) {
  const classes = cn(buttonVariants({ variant, size }), className)
  if (asChild) {
    // data-button: a link styled as a button grows to 44px on touch screens too (index.css).
    return <Slot.Root data-slot="button" data-button="" className={classes} {...props} />
  }
  return <button type="button" data-slot="button" className={classes} {...props} />
}
