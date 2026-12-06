import { useState } from 'react'
import { ErrorNote } from '../../components/ErrorNote'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '../../components/ui/sheet'
import { useMedia } from '../../lib/useMedia'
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

/**
 * Posts a week per platform (FR-54; owner, 6 Dec 2026): type a number, or tap − and +. A tap
 * saves at once; a typed number saves when you leave the box or press Enter. Zero or an empty
 * box means no plan for that platform. A small box on wide screens, a sheet from the bottom on
 * a phone.
 */
function PlanEditor({ plan, children }: { plan: WeekPlan; children: React.ReactNode }) {
  const wide = useMedia('(min-width: 768px)')
  if (wide)
    return (
      <Popover>
        <PopoverTrigger asChild>{children}</PopoverTrigger>
        <PopoverContent align="start" className="w-80">
          <PlanFields plan={plan} />
        </PopoverContent>
      </Popover>
    )
  return (
    <Sheet>
      <SheetTrigger asChild>{children}</SheetTrigger>
      <SheetContent
        side="bottom"
        className="gap-0 rounded-t-panel px-5 pt-5 pb-8"
        // No keyboard popping up the moment it opens: the panel gets focus, not the first box.
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
      >
        <PlanFields plan={plan} sheet />
      </SheetContent>
    </Sheet>
  )
}

function PlanFields({ plan, sheet = false }: { plan: WeekPlan; sheet?: boolean }) {
  const save = useSaveWeekPlan()
  const target = (p: Platform) => plan.platforms.find((x) => x.platform === p)?.target ?? 0
  const set = (platform: Platform, n: number) =>
    save.mutate({ platform, target: n > 0 ? Math.min(n, MAX_TARGET) : null })
  const Title = sheet ? SheetTitle : 'p'
  const Note = sheet ? SheetDescription : 'p'

  return (
    <>
      <Title className="text-md font-semibold">Posts a week</Title>
      <Note className="mt-1 text-sm text-muted">
        Type a number or use − and +. It stays the same every week until you change it.
      </Note>
      <ul className="mt-3 flex flex-col">
        {PLATFORMS.map((p) => {
          const n = target(p)
          return (
            <li
              key={p}
              className="flex items-center gap-2 border-b border-line py-2 text-sm last:border-0"
            >
              <PlatformMark platform={p} />
              <span className="flex-1">{LABEL[p]}</span>
              <Step
                label={`Fewer ${LABEL[p]} posts`}
                disabled={n === 0 || save.isPending}
                onClick={() => set(p, n - 1)}
              >
                −
              </Step>
              {/* Keyed by the saved number, so a tap elsewhere resets what's typed here. */}
              <NumberBox
                key={n}
                label={`${LABEL[p]} posts a week`}
                value={n}
                onSave={(v) => set(p, v)}
              />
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
      <p aria-live="polite" className="mt-2 min-h-5 text-xs text-muted">
        {save.isPending ? 'Saving…' : save.isSuccess ? 'Saved' : ''}
      </p>
      {save.isError && <ErrorNote className="mt-1">{save.error.message}</ErrorNote>}
    </>
  )
}

/** A typed number of posts: digits only; it saves on leaving the box or Enter, if it changed. */
function NumberBox({
  label,
  value,
  onSave,
}: {
  label: string
  value: number
  onSave: (n: number) => void
}) {
  const [text, setText] = useState(value ? String(value) : '')
  const commit = () => {
    const n = Number(text || 0)
    if (n !== value) onSave(n)
  }
  return (
    <input
      aria-label={label}
      inputMode="numeric"
      pattern="[0-9]*"
      placeholder="0"
      value={text}
      maxLength={4}
      onChange={(e) => setText(e.target.value.replace(/\D/g, ''))}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
      }}
      // 16px text, so phones don't zoom in on the box.
      className="h-9 w-14 rounded-control border border-edge bg-surface text-center text-md font-semibold tabular-nums placeholder:font-normal placeholder:text-muted focus:border-ink"
    />
  )
}

/** − and +: plain grey squares, no outline (owner, 6 Dec 2026). */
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
      className="grid size-9 place-items-center rounded-control bg-sunken text-base text-muted hover:text-ink disabled:opacity-40"
    >
      {children}
    </button>
  )
}
