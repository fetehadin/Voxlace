import { useHealth } from '../../api/health'
import { ErrorNote } from '../../components/ErrorNote'
import { PageHeader } from '../../components/PageHeader'

function Part({ name, value }: { name: string; value: string | undefined }) {
  const ok = value === 'ok'
  return (
    <li className="flex items-center justify-between gap-4 py-3">
      <span>{name}</span>
      <span className={ok ? 'font-semibold text-ink' : 'font-semibold text-danger'}>
        {value ?? 'unknown'}
      </span>
    </li>
  )
}

/** Phase 0 demo: the browser shows "API: ok, DB: ok". */
export function StatusPage() {
  const health = useHealth()

  return (
    <div className="mx-auto max-w-column px-4 pt-2 pb-12 md:px-6 md:pb-16">
      <PageHeader title="System status" subtitle="Whether the API and its database answer." />

      <section aria-live="polite" className="mt-6 rounded-panel border border-line bg-surface px-4">
        {health.isPending && <p className="py-3">Checking…</p>}
        {health.isError && <ErrorNote className="py-3">{health.error.message}</ErrorNote>}
        {health.isSuccess && (
          <ul className="divide-y divide-line">
            <Part name="API" value={health.data.api} />
            <Part name="Database" value={health.data.db} />
          </ul>
        )}
      </section>
    </div>
  )
}
