import { Link } from 'react-router'
import { useAdminAudit, type AuditEntry } from '../../api/admin'
import { useZone } from '../../api/me'
import { ErrorNote } from '../../components/ErrorNote'
import { PanelSkeleton } from '../../components/Skeleton'
import { suspendedText } from './format'

/** What each action is called in the log; unknown ones show their code. */
const ACTION: Record<string, string> = {
  'admin.grant': 'Gave admin access',
  'admin.revoke': 'Took admin access away',
  'user.suspend': 'Suspended the account',
  'user.unsuspend': 'Lifted the suspension',
  'user.delete': 'Deleted the account',
  'feedback.reply': 'Replied to feedback',
  'feedback.status': 'Changed a feedback status',
}

function what(e: AuditEntry, zone?: string): string {
  const name = ACTION[e.action] ?? e.action
  const role = typeof e.details.role === 'string' ? e.details.role : null
  if (role && e.action === 'admin.grant')
    return `${name} (${role === 'super' ? 'super admin' : 'admin'})`
  if (e.action === 'user.suspend' && typeof e.details.until === 'string')
    return `${name} (${suspendedText(e.details.until, zone).replace('Suspended ', '')})`
  return name
}

/** FR-57: every admin action, newest first. Kept even after an account is deleted. */
export function AuditTab() {
  const q = useAdminAudit()
  const zone = useZone()
  if (q.isPending) return <PanelSkeleton />
  if (q.isError) return <ErrorNote className="mt-6">{q.error.message}</ErrorNote>

  const when = new Intl.DateTimeFormat('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: zone,
  })
  const entries = q.data.entries
  if (!entries.length) return <p className="mt-8 text-muted">No admin actions yet.</p>

  return (
    <section aria-label="Audit log" className="mt-6 overflow-x-auto">
      <table className="w-full min-w-[36rem] text-sm">
        <thead>
          <tr className="text-left text-xs text-muted">
            <th className="py-2 pr-4 font-normal">When</th>
            <th className="py-2 pr-4 font-normal">Who</th>
            <th className="py-2 pr-4 font-normal">What</th>
            <th className="py-2 font-normal">To whom</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((e) => (
            <tr key={e.id} className="border-t border-line align-top">
              <td className="py-2.5 pr-4 whitespace-nowrap text-muted tabular-nums">
                {when.format(new Date(e.created_at))}
              </td>
              <td className="py-2.5 pr-4">{e.admin_email}</td>
              <td className="py-2.5 pr-4">{what(e, zone)}</td>
              <td className="py-2.5">
                {e.target_user && e.target_exists ? (
                  <Link
                    to={`/admin/users/${e.target_user}`}
                    className="underline-offset-4 hover:underline"
                  >
                    {e.target_email}
                  </Link>
                ) : (
                  (e.target_email ?? '—')
                )}
                {e.target_user && !e.target_exists && (
                  <span className="ml-1.5 text-xs text-muted">(account deleted)</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}
