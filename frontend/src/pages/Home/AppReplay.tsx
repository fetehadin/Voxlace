import type { CSSProperties } from 'react'
import { LogoMark } from '../../components/Logo'
import { PlatformMark } from '../../components/PlatformMark'
import type { Platform } from '../../api/types'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { REPLAY } from './homeContent'

/** Delay for one step of the replay, as a CSS variable the animations read. */
const at = (seconds: number) => ({ '--at': `${seconds}s` }) as CSSProperties

const LINE_GAP = 0.35 // seconds between one streamed paragraph and the next
const CARD_START = 1.6 // after the check-in has typed itself in

/**
 * The homepage's one moving moment (DESIGN.md §4.6, §10): the app itself, replaying a check-in
 * once. The line types in, three drafts write themselves paragraph by paragraph (the app's own
 * streaming), then the X draft is approved for a time. Decorative: screen readers get one
 * sentence instead. With reduced motion, or before the app starts (prerendered), it shows the
 * finished scene.
 */
export function AppReplay() {
  return (
    <figure className="overflow-hidden rounded-t-[18px] border border-b-0 border-line bg-sidebar shadow-float">
      <figcaption className="sr-only">
        Voxlace turning the check-in “{REPLAY.checkin}” into a draft for X, LinkedIn and Telegram,
        and the X draft being approved for Tuesday at 09:00.
      </figcaption>
      <div aria-hidden="true">
        <div className="flex h-10 items-center border-b border-line px-4">
          <span className="mx-auto rounded-full bg-sunken px-4 py-0.5 text-xs text-muted">
            voxlace.fetehadin.com
          </span>
        </div>
        <div className="grid md:grid-cols-[188px_minmax(0,1fr)]">
          <div className="hidden border-r border-line p-3 text-sm md:block">
            <LogoMark className="m-1 mb-5 size-5 text-ink" />
            <p className="rounded-control bg-sunken px-3 py-2">New chat</p>
            <p className="mt-4 px-3 text-xs text-muted">Chats</p>
            <p className="truncate px-3 py-2">Fixed the logout bug</p>
            <p className="truncate px-3 py-2 text-muted">Shipped dark mode</p>
            <p className="truncate px-3 py-2 text-muted">First week of the course</p>
          </div>
          <div className="min-w-0 bg-paper px-4 pt-6 pb-10 md:px-8">
            <p className="home-type ml-auto w-fit max-w-md rounded-[20px] rounded-br-md bg-bubble px-4 py-2.5 text-sm">
              {REPLAY.checkin}
            </p>
            <div className="mt-6 grid gap-3 lg:grid-cols-3">
              {PLATFORMS.map((p, i) => (
                <ReplayDraft key={p} platform={p} start={CARD_START + i * 0.25} />
              ))}
            </div>
          </div>
        </div>
      </div>
    </figure>
  )
}

function ReplayDraft({ platform, start }: { platform: Platform; start: number }) {
  const lines = REPLAY.drafts[platform]
  const done = start + lines.length * LINE_GAP + 0.2
  const approved = platform === 'x'
  return (
    <div className="home-in rounded-panel border border-line bg-surface p-4" style={at(start)}>
      <div className="flex items-center gap-2 text-xs">
        <PlatformMark platform={platform} className="size-4" />
        <span className="font-semibold">{LABEL[platform]}</span>
        <span className="ml-auto text-muted">AI draft</span>
      </div>
      <div className="mt-3 space-y-2 text-sm leading-relaxed">
        {lines.map((line, i) => (
          <p key={i} className="home-in" style={at(start + 0.2 + i * LINE_GAP)}>
            {line}
          </p>
        ))}
      </div>
      <div className="mt-4 flex min-h-8 items-center gap-2 text-xs">
        {approved ? (
          <span
            className="home-approve rounded-full bg-thread px-3 py-1.5 font-semibold text-paper"
            style={at(done + 0.5)}
          >
            Approved for Tue 09:00
          </span>
        ) : (
          <span className="home-in text-muted" style={at(done)}>
            Draft
          </span>
        )}
      </div>
    </div>
  )
}
