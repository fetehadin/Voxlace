// PROTOTYPE B, "The bento": a centred statement hero, a big before/after as the centrepiece,
// then a bento grid of what it does (mixed tile sizes), FAQ in two columns.
import { PlatformMark } from '../../../components/PlatformMark'
import { CHECKIN, DRAFTS, GENERIC, TRUST, YOURS } from './content'
import { Ctas, Faq, Footer, Header } from './parts'

export const nameB = 'The bento'

const tile = 'relative overflow-hidden rounded-[24px] border border-line bg-surface p-6'

export function VariantB() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-paper text-ink">
      <Header />

      {/* Hero: a statement, centred */}
      <section className="relative px-5 pt-20 pb-12 text-center md:pt-28">
        <div className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-[420px] max-w-4xl bg-[radial-gradient(ellipse_at_top,var(--thread)_0%,transparent_60%)] opacity-25" />
        <p className="vx-rise relative mx-auto mb-6 w-fit rounded-full bg-signal/15 px-4 py-1.5 text-sm font-semibold text-signal">
          Free to start · No passwords · You approve every post
        </p>
        <h1 className="vx-rise relative mx-auto max-w-4xl text-[clamp(2.6rem,6.5vw,5.2rem)] leading-[1] font-semibold tracking-tighter">
          Stop writing posts.
          <br />
          <span className="text-thread">Start sharing your work.</span>
        </h1>
        <p className="vx-rise relative mx-auto mt-6 max-w-xl text-lg text-muted">
          One line about your day becomes a post for X, LinkedIn and Telegram, written the way you
          write.
        </p>
        <div className="vx-rise relative mt-9 flex justify-center">
          <Ctas />
        </div>
      </section>

      {/* Centrepiece: before / after */}
      <section className="mx-auto max-w-5xl px-5 pb-24">
        <div className="vx-rise grid overflow-hidden rounded-[28px] border border-line shadow-float md:grid-cols-2">
          <div className="bg-sunken p-8">
            <p className="text-xs font-semibold tracking-widest text-muted uppercase">
              Other AI tools
            </p>
            <p className="mt-4 text-lg text-muted">{GENERIC}</p>
          </div>
          <div className="bg-gradient-to-br from-thread/15 to-signal/10 p-8">
            <p className="text-xs font-semibold tracking-widest text-thread uppercase">
              Voxlace · Example
            </p>
            <p className="mt-4 text-xl leading-relaxed font-semibold">{YOURS}</p>
          </div>
        </div>
      </section>

      {/* Bento */}
      <section id="how" className="mx-auto max-w-wide px-5 pb-24">
        <h2 className="mb-8 text-3xl font-semibold tracking-tight md:text-4xl">
          Everything between your day and your post
        </h2>
        <div className="grid auto-rows-[minmax(180px,auto)] gap-4 md:grid-cols-6">
          {/* Check-in, big */}
          <div className={`${tile} md:col-span-4 md:row-span-2`}>
            <p className="text-sm font-semibold text-thread">① Say what you did</p>
            <h3 className="mt-2 text-2xl font-semibold">One line is enough</h3>
            <div className="mt-6 rounded-[22px] border border-line bg-composer p-4 shadow-composer">
              <p className="vx-type">{CHECKIN}</p>
              <div className="mt-4 flex items-center gap-3">
                <PlatformMark platform="x" className="size-5" />
                <PlatformMark platform="linkedin" className="size-5" />
                <PlatformMark platform="telegram" className="size-5" />
                <span className="ml-auto grid size-9 place-items-center rounded-full bg-primary text-on-primary">
                  ↑
                </span>
              </div>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              {(['x', 'linkedin', 'telegram'] as const).map((p) => (
                <div key={p} className="rounded-panel border border-line p-3 text-xs text-muted">
                  <PlatformMark platform={p} className="mb-2 size-4" />
                  {DRAFTS[p].split('\n\n')[0]}
                </div>
              ))}
            </div>
          </div>
          {/* Voice */}
          <div className={`${tile} bg-thread text-paper md:col-span-2`}>
            <p className="text-sm font-semibold opacity-80">② Teach it your voice</p>
            <h3 className="mt-2 text-xl font-semibold">Learns from your own posts</h3>
            <p className="mt-2 text-sm opacity-80">
              Upload your X, LinkedIn or Telegram export. It never trains a model on them.
            </p>
            <div className="mt-4 flex gap-1.5">
              {[40, 70, 55, 90, 65, 80, 50].map((h, i) => (
                <span key={i} className="w-3 rounded-full bg-paper/50" style={{ height: h / 2 }} />
              ))}
            </div>
          </div>
          {/* Schedule */}
          <div className={`${tile} md:col-span-2`}>
            <p className="text-sm font-semibold text-signal">③ Plan it</p>
            <h3 className="mt-2 text-xl font-semibold">Your week on a calendar</h3>
            <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] text-muted">
              {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
                <div key={i}>
                  {d}
                  <div
                    className={`mt-1 h-8 rounded-md ${i === 1 ? 'bg-linkedin/70' : i === 3 ? 'bg-ink/70' : i === 5 ? 'bg-telegram/70' : 'bg-sunken'}`}
                  />
                </div>
              ))}
            </div>
          </div>
          {/* Platforms */}
          {(
            [
              ['x', 'Opens X with your text ready. You press Post.'],
              ['linkedin', 'Copies your text and opens LinkedIn.'],
              ['telegram', 'Our bot posts approved drafts at your time.'],
            ] as const
          ).map(([p, t]) => (
            <div key={p} className={`${tile} md:col-span-2`}>
              <PlatformMark platform={p} className="size-9" />
              <p className="mt-4 text-muted">{t}</p>
            </div>
          ))}
          {/* Trust, wide */}
          <div className={`${tile} bg-sunken md:col-span-6`}>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
              {TRUST.map(([t, b]) => (
                <div key={t}>
                  <p className="font-semibold">✓ {t}</p>
                  <p className="mt-1 text-sm text-muted">{b}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section id="faq" className="mx-auto max-w-wide px-5 pb-24">
        <h2 className="mb-6 text-3xl font-semibold tracking-tight md:text-4xl">
          Questions, answered
        </h2>
        <Faq columns />
      </section>

      <section className="px-5 pb-24 text-center">
        <h2 className="mx-auto max-w-2xl text-[clamp(2rem,4vw,3.2rem)] leading-tight font-semibold tracking-tight">
          Your next post is <span className="text-thread">one line</span> away.
        </h2>
        <div className="mt-8 flex justify-center">
          <Ctas />
        </div>
      </section>
      <Footer />
    </div>
  )
}
