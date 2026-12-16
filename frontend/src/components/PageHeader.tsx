import type { ReactNode } from 'react'
import { cn } from '../lib/utils'
import { PageBar } from './TopBar'

/**
 * Every app page's header, built one way (DESIGN.md §2, audit P2-1): the page's h1, then any
 * controls that belong next to it (`children`), then `action` pushed to the right. It goes
 * through <PageBar>, so on wide screens it sits in the fixed top bar and on a phone at the top
 * of the page. The optional `subtitle` is one muted line under it, in the page itself, so the
 * 64px bar keeps its height. `className` sets the inner width so the heading lines up with the
 * page's column (the narrow column by default). A wider page also sets --w and --px to its
 * max width and side padding, which .bar-inner (index.css) uses in the top bar.
 */
export function PageHeader({
  title,
  subtitle,
  action,
  children,
  className,
}: {
  title: ReactNode
  subtitle?: ReactNode
  action?: ReactNode
  children?: ReactNode
  className?: string
}) {
  return (
    <>
      <PageBar className={cn('max-w-column px-0', className)}>
        <h1 className="flex min-w-0 items-center gap-3 text-xl font-semibold tracking-tight">
          {title}
        </h1>
        {children}
        {action && <div className="ml-auto flex flex-none items-center gap-2">{action}</div>}
      </PageBar>
      {subtitle && <p className="mt-2 text-sm text-muted">{subtitle}</p>}
    </>
  )
}
