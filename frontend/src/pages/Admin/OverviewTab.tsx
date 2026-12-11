import { Link } from 'react-router'
import { useAdminOverview, useFeedbackCounts, type AdminOverview } from '../../api/admin'
import { Icon } from '../../components/Icon'
import { ErrorNote } from '../../components/ErrorNote'
import { PanelSkeleton } from '../../components/Skeleton'
import { DailyChart } from './DailyChart'
import { Stat, StatGroup, formatNumber } from './Stat'

const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—')

const PLATFORM = { x: 'X', linkedin: 'LinkedIn', telegram: 'Telegram' } as Record<string, string>

/** FR-57: who uses Voxlace, whether they come back, what they make, and how it's running. */
export function OverviewTab() {
  const q = useAdminOverview()
  if (q.isPending) return <PanelSkeleton />
  if (q.isError) return <ErrorNote className="mt-6">{q.error.message}</ErrorNote>
  return <Overview o={q.data} />
}

function Overview({ o }: { o: AdminOverview }) {
  const counts = useFeedbackCounts().data
  const byPlatform = Object.entries(o.drafts_by_platform)
    .sort((a, b) => b[1] - a[1])
    .map(([p, n]) => `${PLATFORM[p] ?? p} ${formatNumber(n)}`)
    .join(' · ')
  const answered = o.ai_calls_today - o.ai_failed_today

  return (
    <>
      {counts && counts.new > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 rounded-panel border border-line bg-surface px-4 py-3">
          <p>
            {counts.new === 1
              ? '1 new piece of feedback waiting'
              : `${formatNumber(counts.new)} new pieces of feedback waiting`}
          </p>
          <Link
            to="/admin/feedback"
            className="inline-flex items-center gap-1 font-semibold text-thread"
          >
            Open the inbox
            <Icon name="arrow-right" className="size-4" />
          </Link>
        </div>
      )}
      <StatGroup title="People">
        <Stat value={o.accounts} label="accounts" sub={`${formatNumber(o.new_7d)} new this week`} />
        <Stat value={o.active_today} label="used it today" />
        <Stat value={o.active_7d} label="in the last 7 days" />
        <Stat
          value={o.active_30d}
          label="in the last 30 days"
          sub={`${formatNumber(o.visits_30d)} visits`}
        />
      </StatGroup>

      <StatGroup title="Coming back">
        <Stat value={o.returning_30d} label="returning (30 days)" sub="used it on 2+ days" />
        <Stat
          value={pct(o.retention_d7, o.retention_cohort)}
          label="week-1 retention"
          sub={`${formatNumber(o.retention_d7)} of ${formatNumber(o.retention_cohort)} who joined 8–37 days ago`}
        />
        <Stat
          value={pct(o.posted_7d, o.drafts_7d)}
          label="drafts posted (7 days)"
          sub={`${formatNumber(o.posted_7d)} of ${formatNumber(o.drafts_7d)} drafts`}
        />
      </StatGroup>

      <DailyChart
        title="People using Voxlace each day"
        days={o.daily}
        metric="people"
        unit={['person', 'people']}
        note={`last 30 days · ${formatNumber(o.visits_30d)} visits`}
      />
      <DailyChart
        title="New accounts each day"
        days={o.daily}
        metric="signups"
        unit={['sign-up', 'sign-ups']}
        note={`last 30 days · ${formatNumber(o.daily.reduce((n, d) => n + d.signups, 0))} in all`}
      />

      <StatGroup title="Made with Voxlace so far">
        <Stat value={o.chats} label="chats" />
        <Stat value={o.drafts} label="drafts" sub={byPlatform || undefined} />
        <Stat value={o.posted} label="posted" />
        <Stat value={o.checkins} label="check-ins" />
      </StatGroup>

      <StatGroup title="Running it">
        <Stat
          value={o.ai_calls_today}
          label="AI calls today"
          sub={
            o.ai_calls_today
              ? `${pct(answered, o.ai_calls_today)} answered · ${formatNumber(o.ai_failed_today)} failed`
              : undefined
          }
        />
        <Stat
          value={o.bot_failed_7d}
          label="bot couldn't post"
          sub="last 7 days"
          tone={o.bot_failed_7d ? 'danger' : undefined}
        />
        <Stat
          value={counts?.open ?? 0}
          label="open feedback"
          sub={counts ? `${formatNumber(counts.new)} new` : undefined}
          tone={counts?.new ? 'danger' : undefined}
        />
        <Stat value={o.admins} label={o.admins === 1 ? 'admin' : 'admins'} />
      </StatGroup>
    </>
  )
}
