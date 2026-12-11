import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  useAdminUser,
  useDeleteUser,
  useLiftSuspension,
  useSetRole,
  useSuspend,
  type AdminRole,
  type AdminUser,
  type SuspendFor,
} from '../../api/admin'
import { useMe, useZone } from '../../api/me'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ErrorNote } from '../../components/ErrorNote'
import { Icon } from '../../components/Icon'
import { PanelSkeleton } from '../../components/Skeleton'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '../../components/ui/dialog'
import { chip, chipOn, secondary } from '../../lib/ui'
import { cn } from '../../lib/utils'
import { formatNumber } from './Stat'
import { isSuspended, ROLE_LABEL, shortDate, suspendedText, utcDay } from './format'
import { Badge } from './UsersTab'

/** FR-57: one person's counts and, for super admins, what can be done to the account. */
export function UserPage() {
  const { id = '' } = useParams()
  const q = useAdminUser(id)
  const zone = useZone()
  const me = useMe().data
  const canAct = me?.admin_role === 'super'

  return (
    <div className="mt-6">
      <Link
        to="/admin/users"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
      >
        <Icon name="chevron-right" className="size-4 rotate-180" />
        All users
      </Link>
      {q.isPending ? (
        <PanelSkeleton />
      ) : q.isError ? (
        <ErrorNote className="mt-4">{q.error.message}</ErrorNote>
      ) : (
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <Counts u={q.data} zone={zone} />
          {canAct && q.data.id !== me?.id ? (
            <Actions u={q.data} />
          ) : (
            <p className="text-sm text-muted">
              {canAct
                ? 'This is your own account. Another super admin can change it.'
                : 'Only a super admin can suspend, delete or change admin access.'}
            </p>
          )}
        </div>
      )}
    </div>
  )
}

function Counts({ u, zone }: { u: AdminUser; zone?: string }) {
  const rows: [string, string][] = [
    ['Chats', formatNumber(u.chats)],
    ['Check-ins', formatNumber(u.checkins)],
    ['Their own posts', formatNumber(u.posts)],
    ['Drafts · posted', `${formatNumber(u.drafts)} · ${formatNumber(u.posted)}`],
    ['This week: drafts · posted', `${formatNumber(u.drafts_7d)} · ${formatNumber(u.posted_7d)}`],
    ['Days active (30 days)', formatNumber(u.active_days_30d)],
    ['AI calls (30 days)', formatNumber(u.ai_calls_30d)],
    ['Telegram channel', u.telegram ? 'Connected' : 'No'],
    ['GitHub', u.github ? 'Connected' : 'No'],
  ]
  return (
    <section aria-label="Account" className="rounded-panel border border-line bg-surface p-4">
      <h2 className="text-md font-semibold break-all">
        {u.email}
        {u.role && <Badge>{ROLE_LABEL[u.role]}</Badge>}
        {isSuspended(u.suspended_until) && <Badge danger>Suspended</Badge>}
      </h2>
      <p className="mt-1 text-xs text-muted">
        Joined {shortDate(u.created_at, zone)} · last active{' '}
        {u.last_active ? `${utcDay(u.last_active)} (UTC)` : 'never'} · {u.timezone}
      </p>
      <dl className="mt-3">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 border-t border-line py-2 text-sm">
            <dt>{k}</dt>
            <dd className="tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-2 text-xs text-muted">Counts only. Admins never see what anyone wrote.</p>
    </section>
  )
}

const DURATIONS: { value: SuspendFor; label: string }[] = [
  { value: '1d', label: '1 day' },
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: 'forever', label: 'Until I lift it' },
]

function Actions({ u }: { u: AdminUser }) {
  const zone = useZone()
  const navigate = useNavigate()
  const setRole = useSetRole(u.id)
  const suspend = useSuspend(u.id)
  const lift = useLiftSuspension(u.id)
  const remove = useDeleteUser(u.id)
  const [nextRole, setNextRole] = useState<AdminRole | null | undefined>(undefined)
  const [suspendOpen, setSuspendOpen] = useState(false)
  const [duration, setDuration] = useState<SuspendFor>('7d')
  const [deleteOpen, setDeleteOpen] = useState(false)
  const suspended = isSuspended(u.suspended_until)
  const isAdmin = u.role !== null

  return (
    <section aria-label="Actions" className="rounded-panel border border-line bg-surface p-4">
      <Action
        title="Admin access"
        detail={
          u.role === 'super'
            ? 'Super admin: sees everything and can act on accounts.'
            : u.role === 'admin'
              ? 'Admin: sees the numbers and the audit log.'
              : 'No admin access.'
        }
      >
        <div className="flex flex-wrap justify-end gap-2">
          {u.role !== 'admin' && (
            <button type="button" className={secondary} onClick={() => setNextRole('admin')}>
              {u.role === 'super' ? 'Make regular admin' : 'Make admin'}
            </button>
          )}
          {u.role !== 'super' && (
            <button type="button" className={secondary} onClick={() => setNextRole('super')}>
              Make super admin
            </button>
          )}
          {isAdmin && (
            <button type="button" className={secondary} onClick={() => setNextRole(null)}>
              Remove admin
            </button>
          )}
        </div>
      </Action>

      <Action
        title={suspended ? suspendedText(u.suspended_until!, zone) : 'Suspend'}
        detail={
          suspended
            ? 'They can log in but can’t use anything.'
            : 'They can’t use Voxlace until it ends.'
        }
      >
        {suspended ? (
          <button
            type="button"
            className={secondary}
            disabled={lift.isPending}
            onClick={() => lift.mutate()}
          >
            Lift suspension
          </button>
        ) : (
          <button
            type="button"
            className={secondary}
            disabled={isAdmin}
            onClick={() => setSuspendOpen(true)}
          >
            Suspend…
          </button>
        )}
      </Action>

      <Action
        title="Delete account"
        detail="Removes every chat, draft and post. They could sign up again with the same email; suspend instead to keep someone out."
        danger
      >
        <button
          type="button"
          disabled={isAdmin}
          onClick={() => setDeleteOpen(true)}
          className="inline-flex min-h-10 items-center rounded-full bg-danger px-4 text-sm font-semibold text-on-primary disabled:opacity-40"
        >
          Delete…
        </button>
      </Action>

      {isAdmin && (
        <p className="mt-2 text-xs text-muted">
          Remove their admin access first to suspend or delete them.
        </p>
      )}
      {lift.error && <ErrorNote className="mt-3">{lift.error.message}</ErrorNote>}

      <ConfirmDialog
        open={nextRole !== undefined}
        onOpenChange={(o) => !o && (setNextRole(undefined), setRole.reset())}
        title={
          nextRole === null
            ? `Remove ${u.email}'s admin access?`
            : `Make ${u.email} ${nextRole === 'super' ? 'a super admin' : 'an admin'}?`
        }
        description={
          nextRole === 'super'
            ? 'A super admin can suspend and delete accounts and give or take admin access, including yours.'
            : nextRole === 'admin'
              ? 'An admin sees the numbers, every account’s counts and the audit log. Never anyone’s writing.'
              : 'They’ll no longer see the Admin page.'
        }
        confirm={
          nextRole === null
            ? 'Remove admin'
            : nextRole === 'super'
              ? 'Make super admin'
              : 'Make admin'
        }
        keep="Cancel"
        busy={setRole.isPending}
        error={setRole.error?.message}
        onConfirm={() =>
          nextRole !== undefined &&
          setRole.mutate(nextRole, { onSuccess: () => setNextRole(undefined) })
        }
      />

      <Dialog open={suspendOpen} onOpenChange={(o) => (setSuspendOpen(o), suspend.reset())}>
        <DialogContent>
          <DialogTitle>Suspend {u.email}?</DialogTitle>
          <DialogDescription>
            They can still log in, but they can’t use anything until it ends. Their drafts stay, and
            the bot won’t post for them meanwhile.
          </DialogDescription>
          <fieldset>
            <legend className="mb-2 text-sm font-semibold">For how long</legend>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((d) => (
                <button
                  key={d.value}
                  type="button"
                  aria-pressed={duration === d.value}
                  onClick={() => setDuration(d.value)}
                  className={cn(chip, duration === d.value && chipOn)}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </fieldset>
          {suspend.error && <ErrorNote>{suspend.error.message}</ErrorNote>}
          <DialogFooter>
            <DialogClose className={secondary}>Cancel</DialogClose>
            <button
              type="button"
              disabled={suspend.isPending}
              onClick={() => suspend.mutate(duration, { onSuccess: () => setSuspendOpen(false) })}
              className="inline-flex min-h-9 items-center rounded-control bg-danger px-3 text-sm font-semibold text-on-primary disabled:opacity-50"
            >
              Suspend
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={(o) => (setDeleteOpen(o), remove.reset())}
        title={`Delete ${u.email}?`}
        description="Every chat, check-in, draft, post, key and connection of theirs goes now. This can't be undone. The audit log keeps a line saying you did it."
        confirm="Delete account"
        keep="Cancel"
        busy={remove.isPending}
        error={remove.error?.message}
        onConfirm={() => remove.mutate(undefined, { onSuccess: () => navigate('/admin/users') })}
      />
    </section>
  )
}

function Action({
  title,
  detail,
  danger,
  children,
}: {
  title: string
  detail: string
  danger?: boolean
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line py-3 first:border-0 first:pt-0">
      <div className="min-w-0 flex-1 basis-56">
        <p className={cn('text-sm font-semibold', danger && 'text-danger')}>{title}</p>
        <p className="text-xs text-muted">{detail}</p>
      </div>
      {children}
    </div>
  )
}
