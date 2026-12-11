import { useDeferredValue, useId, useState } from 'react'
import { Link } from 'react-router'
import { useAdminUsers } from '../../api/admin'
import { useZone } from '../../api/me'
import { ErrorNote } from '../../components/ErrorNote'
import { Icon } from '../../components/Icon'
import { PanelSkeleton } from '../../components/Skeleton'
import { field } from '../../lib/ui'
import { cn } from '../../lib/utils'
import { isSuspended, ROLE_LABEL, shortDate, utcDay } from './format'

/** FR-57: every account, newest first, searchable by email. Counts only. */
export function UsersTab() {
  const [query, setQuery] = useState('')
  const q = useAdminUsers(useDeferredValue(query.trim()))
  const zone = useZone()
  const searchId = useId()

  return (
    <section aria-label="Users" className="mt-6">
      <div className="relative max-w-md">
        <label htmlFor={searchId} className="sr-only">
          Search by email
        </label>
        <Icon
          name="search"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
        />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search by email"
          className={cn(field, 'rounded-full pl-9')}
        />
      </div>

      {q.isPending ? (
        <PanelSkeleton />
      ) : q.isError ? (
        <ErrorNote className="mt-6">{q.error.message}</ErrorNote>
      ) : q.data.users.length === 0 ? (
        <p className="mt-8 text-muted">
          {query ? 'No account matches that email.' : 'No accounts yet.'}
        </p>
      ) : (
        <>
          <p className="mt-4 text-xs text-muted" aria-live="polite">
            {q.data.total === 1 ? '1 account' : `${q.data.total} accounts`}
            {q.data.total > q.data.users.length && `, the newest ${q.data.users.length} shown`}
          </p>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="py-2 pr-4 font-normal">Email</th>
                  <th className="py-2 pr-4 font-normal">Joined</th>
                  <th className="py-2 pr-4 font-normal">Last active (UTC)</th>
                  <th className="py-2 pr-4 text-right font-normal">Drafts</th>
                  <th className="py-2 text-right font-normal">Posted</th>
                </tr>
              </thead>
              <tbody>
                {q.data.users.map((u) => (
                  <tr key={u.id} className="border-t border-line">
                    <td className="py-2.5 pr-4">
                      <Link
                        to={`/admin/users/${u.id}`}
                        className="font-semibold underline-offset-4 hover:underline"
                      >
                        {u.email}
                      </Link>
                      {u.role && <Badge>{ROLE_LABEL[u.role]}</Badge>}
                      {isSuspended(u.suspended_until) && <Badge danger>Suspended</Badge>}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-muted">
                      {shortDate(u.created_at, zone)}
                    </td>
                    <td className="py-2.5 pr-4 whitespace-nowrap text-muted">
                      {u.last_active ? utcDay(u.last_active) : 'Never'}
                    </td>
                    <td className="py-2.5 pr-4 text-right tabular-nums">{u.drafts}</td>
                    <td className="py-2.5 text-right tabular-nums">{u.posted}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

export function Badge({ children, danger }: { children: React.ReactNode; danger?: boolean }) {
  return (
    <span
      className={cn(
        'ml-2 inline-block rounded-full border px-2 py-px text-xs',
        danger ? 'border-danger/40 bg-danger-soft text-danger' : 'border-edge text-ink',
      )}
    >
      {children}
    </span>
  )
}
