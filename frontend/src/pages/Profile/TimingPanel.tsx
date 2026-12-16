import { Icon } from '../../components/Icon'
import { useState } from 'react'
import { ErrorNote } from '../../components/ErrorNote'
import { Confirmed } from '../../components/StatusPill'
import { PanelSkeleton } from '../../components/Skeleton'
import {
  type PlatformInfo,
  useBestHours,
  usePlatform,
  useSavePlatformSettings,
} from '../../api/platforms'
import { useProfile, useSaveProfile } from '../../api/profile'
import { useZone } from '../../api/me'
import type { Platform, RegionGroup, Timing } from '../../api/types'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { dateIn } from '../../lib/time'
import { cn } from '../../lib/utils'
import { Chip } from '../../components/ui/chip'
import { input, primaryButton } from './fields'

/** The five region chips, by clock (docs/API.md); labels are what people call the places. */
export const REGIONS: Array<[RegionGroup, string]> = [
  ['americas', 'Americas'],
  ['europe_west_africa', 'Europe & West Africa'],
  ['east_africa_middle_east', 'East Africa & Middle East'],
  ['south_asia', 'South Asia'],
  ['east_asia_oceania', 'East Asia & Oceania'],
]
const hourFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric' })
const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' })

/**
 * Profile → Timing (FR-16, 3 Dec 2026): for each platform, International or Local, set by
 * Voxlace from the language of your posts and yours to switch; International can be narrowed
 * to a few regions. Each tap saves. Below, the hours you can post, folded away.
 */
export function TimingPanel() {
  return (
    <div className="mt-4 flex flex-col gap-4">
      {PLATFORMS.map((p) => (
        <PlatformTiming key={p} platform={p} />
      ))}
      <PostingHours />
    </div>
  )
}

function PlatformTiming({ platform }: { platform: Platform }) {
  const info = usePlatform(platform)
  return (
    <section
      aria-labelledby={`timing-${platform}`}
      className="rounded-panel border border-line px-4 py-4"
    >
      <h3 id={`timing-${platform}`} className="font-semibold">
        {LABEL[platform]}
      </h3>
      {info.isPending ? (
        <PanelSkeleton />
      ) : info.isError ? (
        <ErrorNote className="mt-3">{info.error.message}</ErrorNote>
      ) : (
        <TimingControls info={info.data} />
      )}
    </section>
  )
}

function TimingControls({ info }: { info: PlatformInfo }) {
  const save = useSavePlatformSettings(info.platform)
  const label = LABEL[info.platform]
  const pick = (t: Timing) => {
    if (t !== info.timing || info.timing_auto) save.mutate({ timing_mode: t })
  }
  const toggleRegion = (r: RegionGroup) =>
    save.mutate({
      regions: info.regions.includes(r)
        ? info.regions.filter((x) => x !== r)
        : [...info.regions, r],
    })
  const chosen = REGIONS.filter(([r]) => info.regions.includes(r)).map(([, l]) => l)

  return (
    <div className="mt-3 flex flex-col gap-3">
      <div
        role="group"
        aria-label={`Timing for ${label}`}
        className="inline-flex w-fit rounded-full border border-line p-0.5"
      >
        {(['international', 'local'] as const).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={info.timing === t}
            disabled={save.isPending}
            onClick={() => pick(t)}
            className={cn(
              'min-h-9 rounded-full px-4 text-sm',
              info.timing === t ? 'bg-primary font-semibold text-on-primary' : 'text-muted',
            )}
          >
            {t === 'international' ? 'International' : 'Local'}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">
        {info.timing === 'local'
          ? 'Timed for where you live.'
          : chosen.length
            ? `Timed for readers in ${chosen.join(', ')}.`
            : `Timed for ${label} readers worldwide.`}{' '}
        {info.timing_auto ? (
          'Voxlace picked this from the language of your posts.'
        ) : (
          <button
            type="button"
            className="underline underline-offset-2 hover:text-ink"
            disabled={save.isPending}
            onClick={() => save.mutate({ timing_mode: 'auto' })}
          >
            Let Voxlace choose
          </button>
        )}
      </p>

      {info.timing === 'international' && (
        <details className="group" open={info.regions.length > 0}>
          <summary className="flex min-h-10 w-fit cursor-pointer list-none items-center gap-2 text-sm">
            <span
              aria-hidden="true"
              className="transition-transform duration-(--duration) group-open:rotate-90"
            >
              <Icon name="chevron-right" className="size-4" />
            </span>
            Choose regions
          </summary>
          <div
            role="group"
            aria-label={`Regions for ${label}`}
            className="mt-2 flex flex-wrap gap-2"
          >
            {REGIONS.map(([r, l]) => (
              <Chip
                size="md"
                key={r}
                on={info.regions.includes(r)}
                disabled={save.isPending}
                onClick={() => toggleRegion(r)}
              >
                {l}
              </Chip>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">Pick none for worldwide.</p>
        </details>
      )}

      {save.isError && <ErrorNote>{save.error.message}</ErrorNote>}
      <p role="status" className="sr-only">
        {save.isSuccess ? 'Saved.' : ''}
      </p>
      <WeekHours platform={info.platform} />
    </div>
  )
}

/** The next seven days' best hours, in the user's own time; days with none left are skipped. */
function WeekHours({ platform }: { platform: Platform }) {
  const today = dateIn(new Date(), useZone())
  const hours = useBestHours(platform, today, 7)
  const days = hours.data?.days.filter((d) => d.best.length) ?? []
  if (!days.length) return null
  return (
    <div>
      <p className="text-sm font-semibold">Best hours this week</p>
      <ul className="mt-1 grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5 text-sm">
        {days.map((d) => (
          <li key={d.date} className="contents">
            <span className="text-muted">{dayFormat.format(new Date(`${d.date}T12:00:00Z`))}</span>
            <span>{d.best.map((h) => hourFormat.format(new Date(2000, 0, 1, h))).join(' · ')}</span>
          </li>
        ))}
      </ul>
      {hours.data?.source === 'your_posts' && (
        <p className="mt-1 text-sm text-muted">From your own posts.</p>
      )}
    </div>
  )
}

/** The hours you can post (FR-45): best hours and picked times stay inside them. */
function PostingHours() {
  const profile = useProfile()
  const save = useSaveProfile()
  const [start, setStart] = useState<string | null>(null)
  const [end, setEnd] = useState<string | null>(null)
  if (!profile.data) return null
  const savedStart = profile.data.post_window_start.slice(0, 5)
  const savedEnd = profile.data.post_window_end.slice(0, 5)
  const from = start ?? savedStart
  const to = end ?? savedEnd
  const changed = from !== savedStart || to !== savedEnd

  return (
    <details
      id="posting-hours"
      className="group scroll-mt-6 rounded-panel border border-line px-4 py-1 open:pb-4"
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold">
        <span
          aria-hidden="true"
          className="transition-transform duration-(--duration) group-open:rotate-90"
        >
          <Icon name="chevron-right" className="size-4" />
        </span>
        Hours you can post
        <span className="ml-auto font-normal text-muted">
          {savedStart}–{savedEnd}
        </span>
      </summary>
      <form
        className="mt-2 flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          save.mutate(
            { post_window_start: from, post_window_end: to },
            {
              onSuccess: () => {
                setStart(null)
                setEnd(null)
              },
            },
          )
        }}
      >
        <label className="w-36 text-sm">
          From
          <input
            className={input}
            type="time"
            value={from}
            onChange={(e) => setStart(e.target.value)}
          />
        </label>
        <label className="w-36 text-sm">
          To
          <input
            className={input}
            type="time"
            value={to}
            onChange={(e) => setEnd(e.target.value)}
          />
        </label>
        <button type="submit" className={primaryButton} disabled={!changed || save.isPending}>
          {save.isPending ? 'Saving…' : 'Save hours'}
        </button>
        <p role="status" className="text-sm text-muted">
          {save.isSuccess && !changed && <Confirmed>Saved.</Confirmed>}
        </p>
      </form>
      {save.isError && <ErrorNote className="mt-2">{save.error.message}</ErrorNote>}
    </details>
  )
}
