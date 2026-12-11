import { useId } from 'react'
import type { AdminDay } from '../../api/admin'
import { cn } from '../../lib/utils'
import { formatNumber } from './Stat'

/** Days are UTC days (CLAUDE.md rule 6), so they're labelled in UTC too. */
const dayLabel = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})
const label = (day: string) => dayLabel.format(new Date(`${day}T00:00:00Z`))

/**
 * Days as bars (DESIGN.md §4.8): grey, today in ink, so it never rests on colour alone
 * (today is also the last bar and named under it). Each bar has its number as a tooltip, and
 * "Show as a table" gives every number to keyboard and screen-reader users.
 */
export function DailyChart({
  title,
  days,
  metric,
  unit,
  note,
}: {
  title: string
  days: AdminDay[]
  metric: 'people' | 'signups'
  unit: [string, string]
  note: string
}) {
  const id = useId()
  const max = Math.max(1, ...days.map((d) => d[metric]))
  const say = (n: number) => `${formatNumber(n)} ${n === 1 ? unit[0] : unit[1]}`
  const total = days.reduce((n, d) => n + d[metric], 0)

  return (
    <section aria-labelledby={id} className="mt-4 rounded-panel border border-line bg-surface p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="text-md font-semibold">
          {title}
        </h2>
        <p className="text-xs text-muted">{note}</p>
      </div>
      <div
        role="img"
        aria-label={`${title}: ${say(total)} in the last ${days.length} days, ${say(days.at(-1)?.[metric] ?? 0)} today.`}
        className="mt-4 flex h-28 items-end gap-[3px] border-b border-line"
      >
        {days.map((d, i) => {
          const today = i === days.length - 1
          return (
            <div
              key={d.day}
              title={`${label(d.day)}: ${say(d[metric])}`}
              className={cn(
                'min-h-px flex-1 rounded-t-[2px]',
                today ? 'bg-ink' : 'bg-muted/45 hover:bg-muted',
              )}
              style={{ height: `${(d[metric] / max) * 100}%` }}
            />
          )
        })}
      </div>
      <div className="mt-1 flex justify-between text-xs text-muted">
        <span>{days[0] ? label(days[0].day) : ''}</span>
        <span>today (UTC)</span>
      </div>
      <details className="mt-3 text-sm">
        <summary className="cursor-pointer font-semibold text-thread">Show as a table</summary>
        <table className="mt-2 w-full max-w-sm text-sm">
          <thead>
            <tr className="text-left text-xs text-muted">
              <th className="py-1 font-normal">Day (UTC)</th>
              <th className="py-1 text-right font-normal">{unit[1]}</th>
            </tr>
          </thead>
          <tbody>
            {[...days].reverse().map((d) => (
              <tr key={d.day} className="border-t border-line">
                <td className="py-1">{label(d.day)}</td>
                <td className="py-1 text-right tabular-nums">{formatNumber(d[metric])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </section>
  )
}
