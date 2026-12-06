import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { cn } from '../lib/utils'

/**
 * A one-line name that, when it's too long, fades out at its end instead of ending in "…"
 * (owner, 6 Dec 2026). The fade (`.fade-name[data-cut]` in index.css) only appears when the
 * text is really cut, so short names keep their last letters crisp.
 */
export function FadeName({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [cut, setCut] = useState(false)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const check = () => setCut(el.scrollWidth > el.clientWidth + 1)
    check()
    if (typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(check)
    watch.observe(el)
    return () => watch.disconnect()
  }, [children])

  return (
    <span
      ref={ref}
      data-cut={cut || undefined}
      className={cn('fade-name min-w-0 overflow-hidden whitespace-nowrap', className)}
    >
      {children}
    </span>
  )
}
