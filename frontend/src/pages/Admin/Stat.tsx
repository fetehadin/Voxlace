import { cn } from '../../lib/utils'

const nf = new Intl.NumberFormat('en-US')

/** One number with its label (DESIGN.md §4.8): the number large, what it counts under it. */
export function Stat({
  value,
  label,
  sub,
  tone,
}: {
  value: number | string
  label: string
  sub?: string
  tone?: 'danger'
}) {
  return (
    <div className="rounded-panel border border-line bg-surface p-4">
      <p
        className={cn(
          'text-2xl font-semibold tracking-tight tabular-nums',
          tone === 'danger' && 'text-danger',
        )}
      >
        {typeof value === 'number' ? nf.format(value) : value}
      </p>
      <p className="mt-0.5 text-sm text-ink">{label}</p>
      {sub && <p className="mt-0.5 text-xs text-muted">{sub}</p>}
    </div>
  )
}

/** A row of stats under a small heading: four across on wide screens, two on a phone. */
export function StatGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title} className="mt-8">
      <h2 className="mb-3 text-md font-semibold">{title}</h2>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{children}</div>
    </section>
  )
}

export const formatNumber = (n: number) => nf.format(n)
