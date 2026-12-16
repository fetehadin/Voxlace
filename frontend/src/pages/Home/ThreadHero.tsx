import type { CSSProperties, ReactNode } from 'react'
import type { Platform } from '../../api/types'
import { PlatformMark } from '../../components/PlatformMark'
import { cn } from '../../lib/utils'
import { REPLAY } from './homeContent'

/** Delay for one step, as a CSS variable the animations read. */
const at = (seconds: number) => ({ '--at': `${seconds}s` }) as CSSProperties

/** What each card shows: the opening of that platform's draft, kept short for the picture. */
const SHOWN: Record<Platform, readonly string[]> = {
  x: [REPLAY.drafts.x[0], REPLAY.drafts.x[2]],
  linkedin: [REPLAY.drafts.linkedin[0]],
  telegram: [`${REPLAY.drafts.telegram[0]} ${REPLAY.drafts.telegram[1]}`],
}

/**
 * Where each card sits on a wide screen. The thread's SVG path (viewBox 560×470, stretched to
 * the stage) passes through the same points: the check-in at the top right, X at the left,
 * LinkedIn at the right, Telegram near the bottom left.
 */
const PLACE: Record<Platform, string> = {
  x: 'lg:left-0 lg:top-[92px]',
  linkedin: 'lg:right-0 lg:top-[196px]',
  telegram: 'lg:left-[6%] lg:top-[318px]',
}

/**
 * One branch per draft, all from the check-in's dot (470, 44): the three drafts come from the
 * check-in at once, not one from another (F13). Each ends on its card's top edge. Telegram's
 * shares LinkedIn's trunk, passes behind the LinkedIn card (in by then) and leaves it by its
 * left edge once that card is fully in, so no line ever crosses text. [path, start].
 */
const BRANCHES: [string, number][] = [
  ['M470 44 C 470 74, 260 62, 250 92', 0.55],
  ['M470 44 C 470 110, 470 150, 470 196', 0.63],
  ['M470 44 C 470 120, 470 150, 470 196 C 470 250, 260 250, 220 285 S 200 308, 200 318', 1.0],
]

/**
 * The homepage's signature (direction A "the thread", DESIGN.md §4.6, §10): one teal thread
 * branches from a check-in to three drafts, one per platform, and the Telegram one is approved.
 * On wide screens the cards scatter on a desk and the branches curve to them; on phones they
 * stack and the thread runs straight down. It draws itself once in the live page; the
 * prerendered copy and reduced motion show it finished. Decorative: screen readers get the
 * caption.
 */
export function ThreadHero() {
  return (
    <figure className="relative">
      <figcaption className="sr-only">
        Voxlace turning the check-in “{REPLAY.checkin}” into a draft for X, LinkedIn and Telegram,
        and the Telegram draft being approved for Tuesday at 09:00.
      </figcaption>
      <div aria-hidden="true" className="relative pl-8 lg:h-[470px] lg:pl-0">
        <svg
          viewBox="0 0 560 470"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-0 hidden size-full overflow-visible text-thread lg:block"
        >
          {BRANCHES.map(([d, start]) => (
            <path
              key={d}
              d={d}
              pathLength={1}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
              className="home-draw"
              style={at(start)}
            />
          ))}
        </svg>
        {/* Phones and tablets: the thread runs straight down the left edge. */}
        <span
          className="home-grow absolute top-5 bottom-8 left-2.5 w-px bg-thread lg:hidden"
          style={at(0.55)}
        />
        <span className="absolute top-4 left-[7px] size-2 rounded-full bg-thread lg:top-[40px] lg:right-[calc(16%-4px)] lg:left-auto" />

        <p className="home-type ml-auto w-fit max-w-[19rem] rounded-bubble rounded-br-md bg-bubble px-4 py-3 text-sm lg:absolute lg:top-0 lg:right-0 lg:max-w-none lg:whitespace-nowrap">
          {REPLAY.checkin}
        </p>
        {/* About 1.9 s in all (F14): the promise lands before a visitor starts scrolling. */}
        <Card platform="x" start={0.8} />
        <Card platform="linkedin" start={0.88} />
        <Card platform="telegram" start={1.1}>
          <span
            className="home-approve mt-3 inline-block rounded-full bg-thread px-3 py-1.5 text-xs font-semibold text-paper"
            style={at(1.6)}
          >
            Approved for Tue 09:00
          </span>
        </Card>
      </div>
    </figure>
  )
}

function Card({
  platform,
  start,
  children,
}: {
  platform: Platform
  start: number
  children?: ReactNode
}) {
  return (
    <div
      className={cn(
        'home-in relative mt-4 rounded-panel border border-line bg-surface p-4 text-sm leading-relaxed shadow-card lg:absolute lg:mt-0 lg:w-[58%]',
        PLACE[platform],
      )}
      style={at(start)}
    >
      <div className="mb-2 flex items-center gap-2 text-xs">
        {/* The mark alone: "𝕏 X" said the name twice (F15). The figcaption names them. */}
        <PlatformMark platform={platform} className="size-4" />
        <span className="ml-auto text-muted">AI draft</span>
      </div>
      <div className="space-y-1.5">
        {SHOWN[platform].map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      {children}
    </div>
  )
}
