import { ErrorNote } from '../../components/ErrorNote'
import { PlatformMark } from '../../components/PlatformMark'
import { Popover, PopoverContent, PopoverTrigger } from '../../components/ui/popover'
import { MAX_TARGET, useSaveWeekPlan, useWeekPlan, type WeekPlan } from '../../api/weekPlan'
import type { Platform } from '../../api/types'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { cn } from '../../lib/utils'

/**
 * The weekly plan (FR-54): how many posts a week you mean to make on each platform, and how
 * many you've marked Posted this week. Hidden until you set one; a quiet "Plan your week"
 * stands in for it. The number stays from week to week until you change it.
 */
export function WeekPlanRow() {
  const plan = useWeekPlan()
  if (!plan.data) return null
  const rows = PLATFORMS.map((p) => plan.data.platforms.find((x) => x.platform === p)!).filter(
    (r) => r?.target,
  )

  const planned = rows.length > 0

  // One editor in one place, whatever shows around it: the first tap turns "Plan your week"
  // into the row, and the open editor must stay open.
  return (
    <div
      role={planned ? 'region' : undefined}
      aria-labelledby={planned ? 'week-plan' : undefined}
      className={cn(
        planned
          ? 'mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-panel border border-line px-4 py-3'
          : 'mt-4',
      )}
    >
      {planned && (
        <>
          <h2 id="week-plan" className="text-sm font-semibold">
            Your plan this week
          </h2>
          <ul className="flex flex-wrap gap-x-6 gap-y-3">
            {rows.map(({ platform, target, posted }) => (
              <li key={platform} className="flex items-center gap-2 text-sm">
                <PlatformMark platform={platform} />
                <span className="sr-only">{LABEL[platform]}:</span>
                <span className={cn(posted >= target! && 'font-semibold')}>
                  {posted} of {target} posted
                </span>
                <span
                  aria-hidden="true"
                  className="h-1.5 w-16 overflow-hidden rounded-full bg-line"
                >
                  <span
                    className="block h-full rounded-full bg-primary"
                    style={{ width: `${Math.min(100, (posted / target!) * 100)}%` }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
      <PlanEditor plan={plan.data}>
        <button
          type="button"
          className={
            planned
              ? 'ml-auto min-h-9 rounded-full border border-edge px-3 text-sm hover:bg-sunken'
              : 'min-h-9 text-sm text-muted underline underline-offset-2 hover:text-ink'
          }
        >
          {planned ? 'Edit plan' : 'Plan your week'}
        </button>
      </PlanEditor>
    </div>
  )
}

/** Posts a week per platform; every tap saves. Zero means no plan for that platform. */
function PlanEditor({ plan, children }: { plan: WeekPlan; children: React.ReactNode }) {
  const save = useSaveWeekPlan()
  const target = (p: Platform) => plan.platforms.find((x) => x.platform === p)?.target ?? 0
  const set = (platform: Platform, n: number) => save.mutate({ platform, target: n > 0 ? n : null })

  return (
    <Popover>
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent align="start" className="w-72">
        <p className="text-sm font-semibold">Posts a week</p>
        <p className="mt-1 text-sm text-muted">It stays the same every week until you change it.</p>
        <ul className="mt-3 flex flex-col gap-2">
          {PLATFORMS.map((p) => {
            const n = target(p)
            return (
              <li key={p} className="flex items-center gap-2 text-sm">
                <PlatformMark platform={p} />
                <span className="flex-1">{LABEL[p]}</span>
                <Step
                  label={`Fewer ${LABEL[p]} posts`}
                  disabled={n === 0 || save.isPending}
                  onClick={() => set(p, n - 1)}
                >
                  −
                </Step>
                <output aria-label={`${LABEL[p]} posts a week`} className="w-6 text-center">
                  {n || '–'}
                </output>
                <Step
                  label={`More ${LABEL[p]} posts`}
                  disabled={n >= MAX_TARGET || save.isPending}
                  onClick={() => set(p, n + 1)}
                >
                  +
                </Step>
              </li>
            )
          })}
        </ul>
        {save.isError && <ErrorNote className="mt-3">{save.error.message}</ErrorNote>}
      </PopoverContent>
    </Popover>
  )
}

function Step({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string
  disabled: boolean
  onClick: () => void
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-9 place-items-center rounded-full border border-edge text-base hover:bg-sunken disabled:opacity-40"
    >
      {children}
    </button>
  )
}
