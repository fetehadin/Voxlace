// PROTOTYPE C, "The product tour": a dark full-bleed hero that shows the real app in a window
// (sidebar, check-in, three drafts), then a vertical timeline, big platform tiles and FAQ.
import { LogoMark } from '../../../components/Logo'
import { PlatformMark } from '../../../components/PlatformMark'
import { CHECKIN, DRAFTS, STEPS, TRUST } from './content'
import { Ctas, DraftCard, Faq, Footer, Header } from './parts'

export const nameC = 'The product tour'

export function VariantC() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-paper text-ink">
      <Header />

      {/* Dark hero with the app in a window. data-theme=dark flips the tokens inside it. */}
      <section data-theme="dark" className="relative overflow-hidden bg-paper text-ink">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_20%_20%,color-mix(in_oklab,var(--thread)_35%,transparent),transparent_45%),radial-gradient(circle_at_85%_60%,color-mix(in_oklab,var(--signal)_30%,transparent),transparent_40%)]" />
        <div className="relative mx-auto max-w-wide px-5 pt-20 text-center">
          <h1 className="vx-rise mx-auto max-w-3xl text-[clamp(2.4rem,5.5vw,4.4rem)] leading-[1.05] font-semibold tracking-tight">
            Share your work every day.
            <br />
            <span className="text-thread">Sound like yourself.</span>
          </h1>
          <p className="vx-rise mx-auto mt-5 max-w-xl text-lg text-muted">
            Tell Voxlace what you did. Get a post for X, LinkedIn and Telegram in your own voice,
            ready for you to approve.
          </p>
          <div className="vx-rise mt-8 flex justify-center">
            <Ctas className="[&>a:first-child]:bg-thread [&>a:first-child]:text-paper" />
          </div>

          {/* App window */}
          <div className="vx-rise relative mx-auto mt-14 max-w-5xl translate-y-10 overflow-hidden rounded-t-[20px] border border-line bg-sidebar text-left shadow-float">
            <div className="flex items-center gap-1.5 border-b border-line px-4 py-3">
              <span className="size-3 rounded-full bg-danger/70" />
              <span className="size-3 rounded-full bg-signal/70" />
              <span className="size-3 rounded-full bg-thread/70" />
              <span className="mx-auto rounded-full bg-sunken px-4 py-1 text-xs text-muted">
                voxlace.fetehadin.com
              </span>
            </div>
            <div className="grid md:grid-cols-[200px_1fr]">
              <aside className="hidden border-r border-line p-4 text-sm md:block">
                <LogoMark className="mb-6 size-6" />
                <p className="mb-2 rounded-control bg-sunken px-3 py-2">+ New chat</p>
                <p className="px-3 py-2 text-muted">Fixed the login bug</p>
                <p className="px-3 py-2 text-muted">Shipped dark mode</p>
                <p className="px-3 py-2 text-muted">Calendar</p>
              </aside>
              <div className="bg-paper p-6 pb-16">
                <p className="ml-auto w-fit max-w-md rounded-[22px] rounded-br-md bg-bubble px-4 py-3 text-sm">
                  {CHECKIN}
                </p>
                <div className="mt-6 grid gap-3 md:grid-cols-3">
                  {(['x', 'linkedin', 'telegram'] as const).map((p, i) => (
                    <DraftCard
                      key={p}
                      platform={p}
                      text={DRAFTS[p]}
                      className="vx-rise"
                      style={{ animationDelay: `${0.6 + i * 0.2}s` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Timeline */}
      <section id="how" className="mx-auto max-w-4xl px-5 pt-32 pb-20">
        <h2 className="text-center text-3xl font-semibold tracking-tight md:text-4xl">
          Three steps, about a minute a day
        </h2>
        <ol className="relative mt-12 space-y-10 border-l-2 border-dashed border-thread/40 pl-10">
          {STEPS.map((s, i) => (
            <li key={s.title} className="relative">
              <span className="absolute top-0 -left-[3.2rem] grid size-10 place-items-center rounded-full bg-thread font-semibold text-paper shadow-float">
                {i + 1}
              </span>
              <h3 className="text-xl font-semibold">{s.title}</h3>
              <p className="mt-1 max-w-xl text-muted">{s.body}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Big platform tiles */}
      <section className="mx-auto grid max-w-wide gap-4 px-5 pb-20 md:grid-cols-3">
        {(
          [
            ['x', 'bg-ink text-paper', 'X', 'Opens X with your text in the box. You press Post.'],
            [
              'linkedin',
              'bg-linkedin text-white',
              'LinkedIn',
              'Copies your text and opens the composer.',
            ],
            [
              'telegram',
              'bg-telegram text-white',
              'Telegram',
              'Connect the bot: it posts approved drafts on time.',
            ],
          ] as const
        ).map(([p, cls, name, t]) => (
          <div key={p} className={`rounded-[24px] p-7 ${cls}`}>
            <PlatformMark platform={p} className="size-10 rounded-lg bg-white p-1.5 text-[#0d0d0d]" />
            <h3 className="mt-8 text-2xl font-semibold">{name}</h3>
            <p className="mt-2 opacity-85">{t}</p>
          </div>
        ))}
      </section>

      {/* Trust strip */}
      <section className="border-y border-line bg-sidebar">
        <div className="mx-auto grid max-w-wide gap-6 px-5 py-10 sm:grid-cols-2 lg:grid-cols-4">
          {TRUST.map(([t, b]) => (
            <div key={t} className="flex gap-3">
              <span className="mt-0.5 grid size-6 flex-none place-items-center rounded-full bg-signal/20 text-xs text-signal">
                ✓
              </span>
              <div>
                <p className="font-semibold">{t}</p>
                <p className="text-sm text-muted">{b}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section
        id="faq"
        className="mx-auto grid max-w-wide gap-10 px-5 py-20 md:grid-cols-[1fr_2fr]"
      >
        <div>
          <h2 className="text-3xl font-semibold tracking-tight md:text-4xl">Questions</h2>
          <p className="mt-3 text-muted">
            Something else? Write to{' '}
            <a href="mailto:voxlacesupport@gmail.com" className="text-thread underline">
              voxlacesupport@gmail.com
            </a>
          </p>
        </div>
        <Faq />
      </section>

      <section data-theme="dark" className="bg-paper px-5 py-20 text-center text-ink">
        <h2 className="text-[clamp(2rem,4vw,3rem)] font-semibold tracking-tight">
          Try it now. It takes one line.
        </h2>
        <div className="mt-8 flex justify-center">
          <Ctas className="[&>a:first-child]:bg-thread [&>a:first-child]:text-paper" />
        </div>
      </section>
      <Footer />
    </div>
  )
}
