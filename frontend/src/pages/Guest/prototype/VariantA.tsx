// PROTOTYPE A, "The thread": a split hero where one line of your day is laced into three
// posts by drawn threads; then sections stacked in one column.
import { PlatformMark } from '../../../components/PlatformMark'
import { CHECKIN, DRAFTS, GENERIC, STEPS, TRUST, YOURS } from './content'
import { Ctas, DraftCard, Faq, Footer, Header } from './parts'

export const nameA = 'The thread'

export function VariantA() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-paper text-ink">
      <Header />

      {/* Hero */}
      <section className="relative">
        <div className="pointer-events-none absolute -top-40 right-[-10%] size-[640px] rounded-full bg-thread/20 blur-3xl" />
        <div className="pointer-events-none absolute top-40 left-[-15%] size-[480px] rounded-full bg-signal/15 blur-3xl" />
        <div className="relative mx-auto grid max-w-wide items-center gap-12 px-5 py-16 md:grid-cols-[1fr_1.1fr] md:py-24">
          <div className="vx-rise">
            <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
              <span className="size-2 rounded-full bg-thread" /> For people who post about their
              work
            </p>
            <h1 className="text-[clamp(2.4rem,5vw,4rem)] leading-[1.05] font-semibold tracking-tight">
              Your day,
              <br />
              <span className="bg-gradient-to-r from-thread to-signal bg-clip-text text-transparent">
                in your voice.
              </span>
            </h1>
            <p className="mt-6 max-w-md text-lg text-muted">
              Say what you did in one line. Voxlace writes it for X, LinkedIn and Telegram, the way
              you write. You approve every post.
            </p>
            <Ctas className="mt-8" />
            <div className="mt-8 flex items-center gap-3 text-sm text-muted">
              <span className="flex -space-x-1">
                <PlatformMark platform="x" className="size-6 rounded-full bg-surface p-1" />
                <PlatformMark platform="linkedin" className="size-6" />
                <PlatformMark platform="telegram" className="size-6" />
              </span>
              One check-in, three platforms
            </div>
          </div>

          {/* The lace: check-in → threads → three posts */}
          <div className="relative mx-auto w-full max-w-xl">
            <div className="vx-rise relative z-10 mx-auto w-fit max-w-sm rounded-[22px] rounded-br-md bg-primary px-5 py-3 text-on-primary shadow-float">
              <p className="text-xs opacity-60">Today's check-in</p>
              <p className="vx-type mt-1 font-semibold">{CHECKIN}</p>
            </div>
            <svg viewBox="0 0 400 90" className="h-20 w-full" fill="none" aria-hidden="true">
              <path
                d="M200 0 C200 50, 60 40, 60 90"
                className="vx-draw stroke-thread"
                strokeWidth="2.5"
              />
              <path d="M200 0 L200 90" className="vx-draw stroke-signal" strokeWidth="2.5" />
              <path
                d="M200 0 C200 50, 340 40, 340 90"
                className="vx-draw stroke-thread"
                strokeWidth="2.5"
              />
            </svg>
            <div className="grid gap-3 sm:grid-cols-3">
              {(['x', 'linkedin', 'telegram'] as const).map((p, i) => (
                <DraftCard
                  key={p}
                  platform={p}
                  text={DRAFTS[p].split('\n\n')[0]}
                  className="vx-rise"
                  style={{ animationDelay: `${0.9 + i * 0.25}s` }}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Sounds like AI vs sounds like you */}
      <section className="mx-auto max-w-wide px-5 py-20">
        <h2 className="text-center text-3xl font-semibold tracking-tight">
          Not another AI-sounding post
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-muted">
          Voxlace learns from the posts you already wrote, so drafts keep your words, your rhythm
          and your sense of humour.
        </p>
        <div className="mx-auto mt-10 grid max-w-4xl gap-5 md:grid-cols-2">
          <figure className="rounded-panel border border-line bg-sunken/60 p-6">
            <figcaption className="mb-3 text-xs font-semibold tracking-wide text-muted uppercase">
              ✕ Sounds like AI
            </figcaption>
            <p className="text-muted line-through decoration-danger/40">{GENERIC}</p>
          </figure>
          <figure className="rounded-panel border-2 border-thread bg-thread/10 p-6">
            <figcaption className="mb-3 text-xs font-semibold tracking-wide text-thread uppercase">
              ✓ Sounds like you · Example
            </figcaption>
            <p className="text-lg">{YOURS}</p>
          </figure>
        </div>
      </section>

      {/* How it works */}
      <section id="how" className="border-y border-line bg-sidebar">
        <div className="mx-auto max-w-wide px-5 py-20">
          <h2 className="text-3xl font-semibold tracking-tight">How it works</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative">
                <span className="bg-gradient-to-br from-thread to-signal bg-clip-text text-6xl font-semibold text-transparent">
                  0{i + 1}
                </span>
                <h3 className="mt-3 text-lg font-semibold">{s.title}</h3>
                <p className="mt-2 text-muted">{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Trust */}
      <section className="mx-auto max-w-wide px-5 py-20">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST.map(([t, b]) => (
            <div key={t} className="rounded-panel border border-line p-5">
              <span className="grid size-9 place-items-center rounded-full bg-thread/15 text-thread">
                ✓
              </span>
              <h3 className="mt-4 font-semibold">{t}</h3>
              <p className="mt-1 text-sm text-muted">{b}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="mx-auto max-w-column px-5 pb-20">
        <h2 className="mb-6 text-3xl font-semibold tracking-tight">Questions</h2>
        <Faq />
      </section>

      {/* Final CTA */}
      <section className="px-5 pb-20">
        <div className="relative mx-auto max-w-wide overflow-hidden rounded-[28px] bg-thread px-8 py-14 text-center text-paper">
          <div className="pointer-events-none absolute -right-20 -bottom-24 size-80 rounded-full bg-signal/40 blur-3xl" />
          <h2 className="relative text-3xl font-semibold tracking-tight">
            Post about your work without the blank page.
          </h2>
          <p className="relative mt-3 opacity-80">Free to start. No card, no passwords.</p>
          <div className="relative mt-8 flex justify-center">
            <Ctas className="[&>a:first-child]:bg-paper [&>a:first-child]:text-ink [&>a:last-child]:border-paper/60 [&>a:last-child]:text-paper" />
          </div>
        </div>
      </section>
      <Footer />
    </div>
  )
}
