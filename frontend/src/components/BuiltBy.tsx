import { cn } from '../lib/utils'

/** The makers, by the owners' request (30 Nov 2026): shown in the formal places only. */
const MAKERS = [
  { name: 'Fetehadin.com', href: 'https://fetehadin.com' },
  { name: 'nezira.work', href: 'https://nezira.work' },
] as const

/**
 * "Built by Fetehadin.com and nezira.work": the credit line for footers, the legal pages and
 * Profile → Account (DESIGN.md §2). Each name links to its site in a new tab.
 */
export function BuiltBy({ className }: { className?: string }) {
  return (
    <span className={cn('text-muted', className)}>
      Built by{' '}
      {MAKERS.map((m, i) => (
        <span key={m.href}>
          {/* No-break space: a name never sits alone on the last line. */}
          {i > 0 && ' and\u00a0'}
          <a
            href={m.href}
            target="_blank"
            rel="noopener noreferrer"
            className="text-ink underline-offset-4 hover:underline"
          >
            {m.name}
          </a>
        </span>
      ))}
    </span>
  )
}
