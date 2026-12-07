import type { CSSProperties, ReactNode } from 'react'
import type { Platform } from '../../api/types'
import { PlatformMark } from '../../components/PlatformMark'
import { LABEL } from '../../lib/platforms'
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

const THREAD =
  'M470 44 C 470 70, 300 70, 250 96 C 300 150, 430 160, 460 200 C 420 260, 200 270, 150 322 C 120 380, 140 420, 210 446'

/**
 * The homepage's signature (direction A "the thread", DESIGN.md §4.6, §10): one teal thread
 * runs from a check-in to three drafts, one per platform, and ends at the approved one. On
 * wide screens the cards scatter on a desk and the thread curves between them; on phones they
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
          className="absolute inset-0 hidden size-full overflow-visible text-thread lg:block"
        >
          <path
            d={THREAD}
            pathLength={1}
            fill="none"
            stroke="currentColor"
            strokeWidth={1.5}
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            className="home-draw"
            style={at(0.9)}
          />
        </svg>
        {/* Phones and tablets: the thread runs straight down the left edge. */}
        <span
          className="home-grow absolute top-5 bottom-8 left-2.5 w-px bg-thread lg:hidden"
          style={at(0.9)}
        />
        <span className="absolute top-4 left-[7px] size-2 rounded-full bg-thread lg:top-[40px] lg:right-[calc(16%-4px)] lg:left-auto" />

        <p className="home-type ml-auto w-fit max-w-[19rem] rounded-[20px] rounded-br-md bg-bubble px-4 py-3 text-sm lg:absolute lg:top-0 lg:right-0 lg:max-w-none lg:whitespace-nowrap">
          {REPLAY.checkin}
        </p>
        <Card platform="x" start={1.4} />
        <Card platform="linkedin" start={1.9} />
        <Card platform="telegram" start={2.4}>
          <span
            className="home-approve mt-3 inline-block rounded-full bg-thread px-3 py-1.5 text-xs font-semibold text-paper"
            style={at(3.4)}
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
        'home-in relative mt-4 rounded-[14px] border border-line bg-surface p-4 text-sm leading-relaxed shadow-card lg:absolute lg:mt-0 lg:w-[58%]',
        PLACE[platform],
      )}
      style={at(start)}
    >
      <div className="mb-2 flex items-center gap-2 text-xs">
        <PlatformMark platform={platform} className="size-4" />
        <span className="font-semibold">{LABEL[platform]}</span>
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
