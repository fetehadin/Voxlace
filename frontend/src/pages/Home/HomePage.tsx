import type { ReactNode } from 'react'
import { BuiltBy } from '../../components/BuiltBy'
import { ContactEmail } from '../../components/ContactEmail'
import { Link } from 'react-router'
import { Wordmark } from '../../components/Logo'
import { PlatformMark } from '../../components/PlatformMark'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { cn } from '../../lib/utils'
import { FAQ, NEVER, STEPS, TRY, WHERE } from './homeContent'
import { ThreadHero } from './ThreadHero'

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

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} id={id} className="scroll-mt-20 border-t border-line">
      <div className="mx-auto max-w-wide px-5 py-20 md:px-8 md:py-24">
        <h2
          id={`${id}-title`}
          className="font-display text-display leading-tight font-medium tracking-[-0.01em] md:text-display-lg"
        >
          {title}
        </h2>
        {children}
      </div>
    </section>
  )
}

/**
 * The homepage for logged-out visitors (FR-50, DESIGN.md §4.6): led by the motto, "Drafts in
 * your voice. You approve every post." On warm paper (the paper world, DESIGN.md §5), the hero's
 * thread runs from a check-in to three drafts and the approved one; then how it works, where
 * posts go, what Voxlace never does, questions and the two ways in. Trying it as a guest lives
 * at /try (FR-47).
 *
 * `still` renders the finished hero with no motion: the build's prerendered HTML (Google's
 * branding check reads it), which React then replaces with the moving version.
 */
export function HomePage({ still = false }: { still?: boolean }) {
  return (
    <div
      data-world="paper"
      className={cn('min-h-screen bg-paper text-ink', !still && 'home-live')}
      // index.html clears this prerendered copy for logged-in visitors and other pages.
      data-prerendered={still ? 'home' : undefined}
    >
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-wide items-center gap-8 px-5 md:px-8">
          <Link to="/" aria-label="Voxlace home" className="text-ink">
            <Wordmark className="h-6 w-auto" />
          </Link>
          {/* Pills like "Log in": a 40px target and a rounded focus ring (F17). */}
          <nav aria-label="Page" className="-ml-3 hidden gap-1 text-sm text-muted md:flex">
            <a href="#how" className="rounded-full px-3 py-2 hover:bg-sunken hover:text-ink">
              How it works
            </a>
            <a href="#questions" className="rounded-full px-3 py-2 hover:bg-sunken hover:text-ink">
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
        <section>
          <div className="mx-auto grid max-w-wide items-center gap-12 px-5 pt-12 pb-16 md:px-8 md:pt-16 lg:grid-cols-[1fr_1.08fr] lg:pb-20">
            <div>
              <h1 className="font-display text-hero leading-[1.02] font-medium tracking-[-0.02em]">
                <span className="block text-balance">Drafts in your voice.</span>
                <span className="block text-balance text-muted">You approve every post.</span>
              </h1>
              <p className="mt-5 max-w-[30rem] text-lg leading-relaxed text-pretty text-muted">
                Voxlace learns how you write from your own posts. Tell it what you did today in one
                line, and it drafts that day’s post for X, LinkedIn and Telegram.
              </p>
              <div className="mt-8">
                <WaysIn />
              </div>
              <p className="mt-4 text-sm text-muted">
                No account needed to try. Nothing posts until you approve it.
              </p>
            </div>
            <ThreadHero />
          </div>
        </section>

        <Section id="how" title="How it works">
          {/* The hero's thread again: it joins the three steps and ends filled at the approval.
              Wide: one line from the first dot's centre to the third's (the third column starts
              a third of the way back plus 4/3 of the 2rem gap; its dot's centre is 0.4375rem in).
              Phones: a piece under each dot that reaches the next one, so it never runs past the
              last (F16). */}
          <ol className="relative mt-12 grid gap-10 md:grid-cols-3 md:gap-8">
            <span
              aria-hidden="true"
              className="absolute top-1.5 right-[calc(33.333%-1.771rem)] left-1.5 hidden h-px bg-thread md:block"
            />
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative pl-9 md:pl-0">
                {i < STEPS.length - 1 && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 left-1.5 h-[calc(100%+2.5rem)] w-px bg-thread md:hidden"
                  />
                )}
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute top-0 left-0 block size-3.5 rounded-full border-[1.5px] border-thread md:relative',
                    i === STEPS.length - 1 ? 'bg-thread' : 'bg-paper',
                  )}
                />
                <span className="text-sm font-semibold text-thread md:mt-5 md:block">
                  Step {i + 1}
                </span>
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
                <span aria-hidden="true" className="mt-3.5 h-px w-4 flex-none bg-ink" />
                {n}
              </li>
            ))}
          </ul>
        </Section>

        <Section id="questions" title="Questions">
          {/* Two independent columns (owner, 11 Dec 2026): an open answer only pushes down the
              questions under it, never leaves an empty block beside it. One answer open at a
              time (name="faq"). */}
          <div className="mt-10 grid items-start gap-x-12 md:grid-cols-2">
            {[0, 1].map((col) => (
              <div key={col}>
                {FAQ.filter((_, i) => i % 2 === col).map(([q, a]) => (
                  <details key={q} name="faq" className="group border-b border-line">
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
            ))}
          </div>
          <p className="mt-8 text-muted">
            Something else? Write to{' '}
            <ContactEmail className="text-ink underline underline-offset-4" />
          </p>
        </Section>

        <section aria-labelledby="start-title" className="border-t border-line bg-sidebar">
          <div className="mx-auto max-w-wide px-5 py-20 md:px-8 md:py-28">
            {/* The thread's last stretch, ending in the filled dot of an approved post. */}
            <span aria-hidden="true" className="flex items-center">
              <span className="h-px w-16 bg-thread" />
              <span className="size-2.5 rounded-full bg-thread" />
            </span>
            <h2
              id="start-title"
              className="mt-8 max-w-3xl font-display text-headline leading-[1.05] font-medium tracking-[-0.02em]"
            >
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
        {/* The credit in the middle, between the wordmark and the links (owner, 11 Dec 2026). */}
        <div className="mx-auto flex max-w-wide flex-col gap-y-4 px-5 py-8 text-sm text-muted md:grid md:grid-cols-[1fr_auto_1fr] md:items-center md:px-8">
          <Wordmark className="h-5 w-auto text-ink" />
          <BuiltBy className="md:text-center" />
          <span className="flex gap-5 md:justify-self-end">
            <Link to="/privacy" className="hover:text-ink">
              Privacy
            </Link>
            <Link to="/terms" className="hover:text-ink">
              Terms
            </Link>
            <ContactEmail className="hover:text-ink">Contact</ContactEmail>
          </span>
        </div>
      </footer>
    </div>
  )
}
