import { useAdminSystem, type SystemCheck } from '../../api/admin'
import { ErrorNote } from '../../components/ErrorNote'
import { Icon } from '../../components/Icon'
import { PanelSkeleton } from '../../components/Skeleton'
import { cn } from '../../lib/utils'

/**
 * FR-57: how this server is set up. Secrets show only "Set" or "Not set", never their value.
 * A problem says so in words and an icon, not colour alone.
 */
export function SystemTab() {
  const q = useAdminSystem()
  if (q.isPending) return <PanelSkeleton />
  if (q.isError) return <ErrorNote className="mt-6">{q.error.message}</ErrorNote>
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {q.data.groups.map((g) => (
        <section
          key={g.title}
          aria-label={g.title}
          className="mt-6 rounded-panel border border-line bg-surface p-4"
        >
          <h2 className="text-md font-semibold">{g.title}</h2>
          <dl className="mt-2">
            {g.checks.map((c) => (
              <Row key={c.label} check={c} />
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}

function Row({ check }: { check: SystemCheck }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-0.5 border-t border-line py-2.5 first:border-0">
      <dt className="min-w-0">
        <span className="text-sm">{check.label}</span>
        {check.hint && (
          <span className="block font-mono text-xs break-all text-muted">{check.hint}</span>
        )}
      </dt>
      <dd
        className={cn(
          'flex items-center gap-1.5 text-sm font-semibold break-all',
          check.ok === false && 'text-danger',
          check.ok === true && 'text-success',
        )}
      >
        {check.ok === true && <Icon name="check" className="size-4 flex-none" />}
        {check.ok === false && <Icon name="alert" className="size-4 flex-none" />}
        {check.value}
        {check.ok === false && <span className="sr-only">(needs attention)</span>}
      </dd>
    </div>
  )
}
