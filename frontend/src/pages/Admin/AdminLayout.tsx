import { Suspense } from 'react'
import { NavLink, Outlet } from 'react-router'
import { useFeedbackCounts } from '../../api/admin'
import { useMe } from '../../api/me'
import { PanelSkeleton } from '../../components/Skeleton'
import { PageBar } from '../../components/TopBar'
import { cn } from '../../lib/utils'

const TABS = [
  { to: '/admin', label: 'Overview', end: true },
  { to: '/admin/users', label: 'Users' },
  { to: '/admin/feedback', label: 'Feedback' },
  { to: '/admin/ai', label: 'AI' },
  { to: '/admin/audit', label: 'Audit log' },
  { to: '/admin/system', label: 'System' },
]

const ROLE_NAME = { admin: 'Admin', super: 'Super admin' } as const

/**
 * The admin panel's frame (FR-57, DESIGN.md §4.8): "Admin" and your role in the top bar, the
 * tabs under it, the tab's page below. For anyone who isn't an admin it doesn't exist: the
 * same "not found" as any unknown page, and the API answers 404 too.
 */
export function AdminLayout() {
  const me = useMe()
  const role = me.data?.admin_role
  const fresh = useFeedbackCounts(Boolean(role)).data?.new ?? 0

  if (me.isPending)
    return (
      <div className="mx-auto max-w-wide px-4 md:px-6">
        <PanelSkeleton />
      </div>
    )
  if (!role)
    return (
      <div className="mx-auto max-w-column px-4 py-16 text-center">
        <h1 className="text-xl font-semibold">That page doesn't exist</h1>
      </div>
    )

  return (
    <div className="mx-auto max-w-wide px-4 pt-2 pb-12 md:px-6 md:pb-16">
      <PageBar className="max-w-wide px-0 md:px-6">
        <h1 className="text-xl font-semibold tracking-tight">Admin</h1>
        <span className="ml-auto rounded-full border border-line px-2.5 py-0.5 text-xs text-muted">
          {ROLE_NAME[role]}
        </span>
      </PageBar>
      <nav aria-label="Admin" className="mt-4 max-w-full overflow-x-auto">
        <ul className="flex w-max gap-0.5 rounded-control border border-line p-1">
          {TABS.map((t) => (
            <li key={t.to}>
              <NavLink
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  cn(
                    'flex min-h-8 items-center rounded-control px-3 text-sm whitespace-nowrap text-muted transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken hover:text-ink',
                    isActive && 'bg-sunken font-semibold text-ink',
                  )
                }
              >
                {t.label}
                {t.to === '/admin/feedback' && fresh > 0 && (
                  <>
                    <span
                      aria-hidden="true"
                      className="ml-1.5 grid min-w-5 place-items-center rounded-full bg-danger px-1.5 text-xs font-semibold text-on-primary tabular-nums"
                    >
                      {fresh}
                    </span>
                    <span className="sr-only">{` ${fresh} new`}</span>
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
      <Suspense fallback={null}>
        <Outlet />
      </Suspense>
    </div>
  )
}
