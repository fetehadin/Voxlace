import { useState } from 'react'
import { useAdminAI, type AdminAI } from '../../api/admin'
import { ErrorNote } from '../../components/ErrorNote'
import { PanelSkeleton } from '../../components/Skeleton'
import { chip, chipOn } from '../../lib/ui'
import { cn } from '../../lib/utils'
import { DailyChart } from './DailyChart'
import { Stat, StatGroup, formatNumber } from './Stat'

const RANGES = [7, 14, 30]
const pct = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : '—')
const ms = (n: number | null) =>
  n === null ? '—' : n >= 1000 ? `${(n / 1000).toFixed(1)} s` : `${n} ms`

/** What each job is called, for the "By job" table. Unknown ones show their code. */
const PURPOSE: Record<string, string> = {
  draft: 'Writing drafts',
  draft_rewrite: 'Rewriting a draft that was too long',
  draft_originality: 'Rewriting a draft too close to a creator',
  revise: 'Changes in the chat',
  proofread: 'Fixing mistakes after an edit',
  idea: 'Post ideas',
  thread_title: 'Chat titles',
  summary: 'Summary cards',
  voice_card: 'Voice cards',
  transcribe: 'Voice notes',
  github_judge: 'GitHub suggestions',
  tag_inspiration: "Tagging creators' posts",
  guest_draft: 'Guest drafts',
  guest_idea: 'Guest ideas',
  guest_revise: 'Guest changes',
}

/**
 * FR-57: how the AI is doing, from `ai_calls`. Counts, times and error messages from the
 * providers; never anyone's prompts or drafts.
 */
export function AITab() {
  const [days, setDays] = useState(14)
  const q = useAdminAI(days)
  return (
    <section aria-label="AI" className="mt-6">
      <div role="group" aria-label="Period" className="flex flex-wrap gap-2">
        {RANGES.map((d) => (
          <button
            key={d}
            type="button"
            aria-pressed={days === d}
            onClick={() => setDays(d)}
            className={cn(chip, days === d && chipOn)}
          >
            {d} days
          </button>
        ))}
      </div>
      {q.isPending ? (
        <PanelSkeleton />
      ) : q.isError ? (
        <ErrorNote className="mt-6">{q.error.message}</ErrorNote>
      ) : (
        <Body a={q.data} />
      )}
    </section>
  )
}

function Body({ a }: { a: AdminAI }) {
  const days = a.daily.map((d) => ({ day: d.day, people: d.calls, visits: 0, signups: d.failed }))
  return (
    <>
      <StatGroup title={`Last ${a.days} days`}>
        <Stat
          value={a.calls}
          label="AI calls"
          sub={`${formatNumber(a.people)} people · ${formatNumber(a.guest_calls)} by guests`}
        />
        <Stat
          value={pct(a.calls - a.failed, a.calls)}
          label="answered"
          sub={`${formatNumber(a.failed)} failed`}
          tone={a.calls && a.failed / a.calls > 0.1 ? 'danger' : undefined}
        />
        <Stat
          value={pct(a.own_key_calls, a.calls)}
          label="on people's own keys"
          sub="the rest on the app's free keys"
        />
        <Stat
          value={a.models.length}
          label={a.models.length === 1 ? 'model used' : 'models used'}
        />
      </StatGroup>

      <DailyChart
        title="AI calls each day"
        days={days}
        metric="people"
        unit={['call', 'calls']}
        note={`last ${a.days} days · ${formatNumber(a.calls)} calls`}
      />
      <DailyChart
        title="Failed calls each day"
        days={days}
        metric="signups"
        unit={['failed call', 'failed calls']}
        note={`${formatNumber(a.failed)} in all`}
      />

      <Table
        title="By model"
        head={['Model', 'Calls', 'Failed', 'Median', 'Slowest 5%', 'Tokens in · out']}
        rows={a.models.map((m) => [
          <span key="m" className="font-mono text-xs break-all">
            {m.provider}:{m.model}
          </span>,
          formatNumber(m.calls),
          `${formatNumber(m.failed)} (${pct(m.failed, m.calls)})`,
          ms(m.median_ms),
          ms(m.p95_ms),
          `${formatNumber(m.tokens_in)} · ${formatNumber(m.tokens_out)}`,
        ])}
      />
      <Table
        title="By job"
        head={['Job', 'Calls', 'Failed']}
        rows={a.purposes.map((p) => [
          PURPOSE[p.purpose] ?? p.purpose,
          formatNumber(p.calls),
          `${formatNumber(p.failed)} (${pct(p.failed, p.calls)})`,
        ])}
      />
      <Table
        title="Most common errors"
        head={['What the provider said', 'Calls']}
        rows={a.errors.map((e) => [
          <span key="e" className="font-mono text-xs break-all">
            {e.error}
          </span>,
          formatNumber(e.calls),
        ])}
        empty="No errors in this period."
      />
    </>
  )
}

function Table({
  title,
  head,
  rows,
  empty = 'No AI calls in this period.',
}: {
  title: string
  head: string[]
  rows: React.ReactNode[][]
  empty?: string
}) {
  return (
    <section aria-label={title} className="mt-8">
      <h2 className="mb-2 text-md font-semibold">{title}</h2>
      {rows.length === 0 ? (
        <p className="text-sm text-muted">{empty}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[32rem] text-sm">
            <thead>
              <tr className="text-left text-xs text-muted">
                {head.map((h, i) => (
                  <th key={h} className={cn('py-2 pr-4 font-normal', i > 0 && 'text-right')}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i} className="border-t border-line">
                  {r.map((c, j) => (
                    <td
                      key={j}
                      className={cn(
                        'py-2.5 pr-4 align-top',
                        j > 0 && 'text-right tabular-nums whitespace-nowrap',
                      )}
                    >
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
