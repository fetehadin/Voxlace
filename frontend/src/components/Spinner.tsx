import { cn } from '../lib/utils'

/** A small turning ring for "working"; still with reduced motion, so the label must say it too. */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-4 flex-none rounded-full border-2 border-current border-t-transparent motion-safe:animate-spin',
        className,
      )}
    />
  )
}
