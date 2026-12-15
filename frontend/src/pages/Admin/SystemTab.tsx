import { useAdminErrors, useAdminSystem, type AdminErrors, type SystemCheck } from '../../api/admin'
import { ErrorNote } from '../../components/ErrorNote'
import { Icon } from '../../components/Icon'
import { PanelSkeleton } from '../../components/Skeleton'
import { cn } from '../../lib/utils'
import { shortDate } from './format'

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
      <ErrorsPanel />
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

const time = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso))

/**
 * NFR-20: crashes on the server, from `app_errors`. Each shows the reference the user saw in
 * "Something went wrong (Reference: …)", so a report leads straight to its entry and its log
 * lines. Type and code location only, never the error's message.
 */
function ErrorsPanel() {
  const q = useAdminErrors(14)
  return (
    <section
      aria-label="Errors"
      className="mt-6 rounded-panel border border-line bg-surface p-4 lg:col-span-2"
    >
      <h2 className="text-md font-semibold">Errors</h2>
      {q.isPending && <p className="mt-2 text-sm text-muted">Loading…</p>}
      {q.isError && <ErrorNote className="mt-2">{q.error.message}</ErrorNote>}
      {q.data && <ErrorsBody data={q.data} />}
    </section>
  )
}

function ErrorsBody({ data }: { data: AdminErrors }) {
  const today = data.daily.at(-1)?.errors ?? 0
  if (data.total === 0)
    return (
      <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-success">
        <Icon name="check" className="size-4 flex-none" />
        No server errors in the last {data.days} days.
      </p>
    )
  return (
    <>
      <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-danger">
        <Icon name="alert" className="size-4 flex-none" />
        {data.total} {data.total === 1 ? 'error' : 'errors'} in the last {data.days} days, {today}{' '}
        today
      </p>
      <h3 className="mt-4 text-sm font-semibold">Most common</h3>
      <ul className="mt-1">
        {data.kinds.map((k) => (
          <li
            key={`${k.error_type} ${k.location}`}
            className="flex flex-wrap justify-between gap-x-4 border-t border-line py-2 text-sm first:border-0"
          >
            <span className="min-w-0">
              <span className="font-semibold">{k.error_type}</span>
              <span className="block font-mono text-xs break-all text-muted">{k.location}</span>
            </span>
            <span className="text-muted">
              {k.count}× · last {shortDate(k.last_at)} {time(k.last_at)}
            </span>
          </li>
        ))}
      </ul>
      <h3 className="mt-4 text-sm font-semibold">Latest</h3>
      <ul className="mt-1">
        {data.recent.map((e) => (
          <li
            key={e.request_id}
            className="flex flex-wrap justify-between gap-x-4 border-t border-line py-2 text-sm first:border-0"
          >
            <span className="min-w-0 break-all">
              <span className="font-mono text-xs">
                {e.method} {e.route}
              </span>{' '}
              <span className="text-muted">· {e.error_type}</span>
            </span>
            <span className="text-muted">
              {shortDate(e.created_at)} {time(e.created_at)} · ref{' '}
              <span className="font-mono">{e.request_id}</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  )
}
