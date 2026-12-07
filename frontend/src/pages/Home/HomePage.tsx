import type { CSSProperties, ReactNode } from 'react'
import { BuiltBy } from '../../components/BuiltBy'
import { Link } from 'react-router'
import { Wordmark } from '../../components/Logo'
import { PlatformMark } from '../../components/PlatformMark'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { cn } from '../../lib/utils'
import { AppReplay } from './AppReplay'
import { FAQ, NEVER, STEPS, TRY, WHERE } from './homeContent'

const big =
  'inline-flex min-h-12 items-center justify-center rounded-full px-6 text-md font-semibold transition-opacity duration-(--duration) ease-(--ease) hover:opacity-90'
const solid = `${big} bg-primary text-on-primary`
const outline = `${big} border border-edge text-ink hover:bg-sunken hover:opacity-100`

/** Try it (as a guest, no account) and Create an account: the page's two ways in. */
function WaysIn() {
  return (
    <div className="flex flex-wrap gap-3">
      <Link to={TRY} className={solid}>
        Try it free
      </Link>
      <Link to="/login" state={{ mode: 'signup' }} className={outline}>
        Create an account
      </Link>
    </div>
  )
}

/**
 * Phones only (7 Dec 2026): the replay's three beats in one row right under the buttons, since
 * the window's approve moment is far below the fold there. Decorative: the paragraph above says
 * the same in words.
 */
function PhoneBeats() {
  const beat =
    'home-in flex flex-col items-center gap-2 rounded-panel border border-line bg-surface px-2 py-3 text-center'
  return (
    <div aria-hidden="true" className="mt-8 grid grid-cols-3 gap-2 text-xs md:hidden">
      <div className={beat} style={{ '--at': '0.2s' } as CSSProperties}>
        <span className="rounded-full rounded-br-sm bg-bubble px-2.5 py-1">One line</span>
        <span className="text-muted">about your day</span>
      </div>
      <div className={beat} style={{ '--at': '0.5s' } as CSSProperties}>
        <span className="flex h-6 items-center gap-1.5">
          {PLATFORMS.map((p) => (
            <PlatformMark key={p} platform={p} className="size-4" />
          ))}
        </span>
        <span className="text-muted">a draft for each</span>
      </div>
      <div className={beat} style={{ '--at': '0.8s' } as CSSProperties}>
        <span className="home-approve rounded-full bg-thread px-2.5 py-1 font-semibold text-paper">
          Approved
        </span>
        <span className="text-muted">only by you</span>
      </div>
    </div>
  )
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} id={id} className="scroll-mt-20 border-t border-line">
      <div className="mx-auto max-w-wide px-5 py-20 md:px-8 md:py-24">
        <h2 id={`${id}-title`} className="text-2xl font-semibold tracking-tight md:text-[2.25rem]">
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}

/**
 * The homepage for logged-out visitors (FR-50, DESIGN.md §4.6): led by the motto, "Drafts in
 * your voice. You approve every post." The app itself replays a check-in in the hero; then how
 * it works, where posts go, what Voxlace never does, questions and the two ways in. Trying it
 * as a guest lives at /try (FR-47).
 *
 * `still` renders the finished replay with no motion: the build's prerendered HTML (Google's
 * branding check reads it), which React then replaces with the moving version.
 */
export function HomePage({ still = false }: { still?: boolean }) {
  return (
    <div
      className={cn('min-h-screen bg-paper text-ink', !still && 'home-live')}
      // index.html clears this prerendered copy for logged-in visitors and other pages.
      data-prerendered={still ? 'home' : undefined}
    >
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-wide items-center gap-8 px-5 md:px-8">
          <Link to="/" aria-label="Voxlace home" className="text-ink">
            <Wordmark className="h-6 w-auto" />
          </Link>
          <nav aria-label="Page" className="hidden gap-6 text-sm text-muted md:flex">
            <a href="#how" className="hover:text-ink">
              How it works
            </a>
            <a href="#questions" className="hover:text-ink">
              Questions
            </a>
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <Link to="/login" className="rounded-full px-4 py-2 text-sm hover:bg-sunken">
              Log in
            </Link>
            <Link
              to={TRY}
              className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-primary"
            >
              Try it free
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* The hero is the app's own dark theme: the window in it looks like the real thing. */}
        <section data-theme="dark" className="bg-paper text-ink">
          <div className="mx-auto max-w-wide px-5 pt-12 md:px-8 md:pt-14">
            <h1 className="max-w-4xl text-[clamp(2.4rem,5.6vw,4.5rem)] leading-[1.02] font-semibold tracking-[-0.035em]">
              <span className="block text-balance">Drafts in your voice.</span>
              <span className="block text-balance text-muted">You approve every post.</span>
            </h1>
            <div className="mt-6 flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
              <p className="max-w-[34rem] text-lg leading-relaxed text-pretty text-muted">
                Voxlace learns how you write from your own posts. Tell it what you did today in one
                line, and it drafts that day’s post for X, LinkedIn and Telegram.
              </p>
              <WaysIn />
            </div>
            <PhoneBeats />
            <div className="mt-10 md:mt-12">
              <AppReplay />
            </div>
          </div>
        </section>

        <Section id="how" title="How it works">
          <ol className="mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            {STEPS.map((s, i) => (
              <li key={s.title} className="border-t-2 border-ink pt-5">
                <span className="text-sm font-semibold text-thread">Step {i + 1}</span>
                <h3 className="mt-2 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 max-w-xs text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </Section>

        <Section id="where" title="Where your posts go">
          <ul className="mt-10 divide-y divide-line border-y border-line">
            {PLATFORMS.map((p) => (
              <li
                key={p}
                className="grid gap-2 py-6 md:grid-cols-[240px_minmax(0,1fr)] md:items-center"
              >
                <span className="flex items-center gap-3 text-lg font-semibold">
                  <PlatformMark platform={p} className="size-6" />
                  {LABEL[p]}
                </span>
                <span className="text-muted">{WHERE[p]}</span>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="never" title="Voxlace never">
          <ul className="mt-10 grid gap-x-8 sm:grid-cols-2">
            {NEVER.map((n) => (
              <li key={n} className="flex gap-4 border-b border-line py-5 text-lg md:text-xl">
                <span
                  aria-hidden="true"
                  className="mt-1 size-2.5 flex-none rounded-full bg-signal"
                />
                {n}
              </li>
            ))}
          </ul>
        </Section>

        <Section id="questions" title="Questions">
          <div className="mt-10 grid gap-x-12 md:grid-cols-2">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group border-b border-line">
                <summary className="flex min-h-16 cursor-pointer list-none items-center justify-between gap-4 font-semibold [&::-webkit-details-marker]:hidden">
                  {q}
                  <span
                    aria-hidden="true"
                    className="grid size-7 flex-none place-items-center rounded-full border border-line text-muted transition-transform duration-(--duration) group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="pb-5 leading-relaxed text-muted">{a}</p>
              </details>
            ))}
          </div>
          <p className="mt-8 text-muted">
            Something else? Write to{' '}
            <a
              href="mailto:voxlacesupport@gmail.com"
              className="text-ink underline underline-offset-4"
            >
              voxlacesupport@gmail.com
            </a>
            .
          </p>
        </Section>

        <section data-theme="dark" className="bg-paper text-ink">
          <div className="mx-auto max-w-wide px-5 py-20 md:px-8 md:py-28">
            <h2 className="max-w-3xl text-[clamp(2rem,4.5vw,3.5rem)] leading-[1.05] font-semibold tracking-[-0.03em]">
              What did you do today?
            </h2>
            <p className="mt-4 max-w-xl text-lg text-muted">
              Write it in one line and see your drafts. No account needed to try.
            </p>
            <div className="mt-10">
              <WaysIn />
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-wide flex-wrap items-center gap-x-8 gap-y-3 px-5 py-8 text-sm text-muted md:px-8">
          <Wordmark className="h-5 w-auto text-ink" />
          <span>Drafts in your voice. You approve every post.</span>
          <BuiltBy />
          <span className="flex gap-5 md:ml-auto">
            <Link to="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-ink">
              Terms
            </Link>
            <a href="mailto:voxlacesupport@gmail.com" className="hover:text-ink">
              Contact
            </a>
          </span>
        </div>
      </footer>
    </div>
  )
}
