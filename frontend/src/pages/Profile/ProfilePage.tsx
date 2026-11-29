import { useContext, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { BehindProfile } from '../../lib/profileWindow'
import { Dialog, DialogContent, DialogTitle } from '../../components/ui/dialog'
import { useMe } from '../../api/me'
import type { Platform } from '../../api/types'
import { Tabs as TabsPrimitive } from 'radix-ui'
import { Icon, type IconName } from '../../components/Icon'
import { Tabs, TabsContent } from '../../components/ui/tabs'
import { useMedia } from '../../lib/useMedia'
import { cn } from '../../lib/utils'
import { LABEL, PLATFORMS } from '../../lib/platforms'
import { AboutYou } from './AboutYou'
import { Connections } from './Connections'
import { AccountSettings } from './AccountSettings'
import { AudiencePanel } from './AudiencePanel'
import { Chip } from './Chip'
import { StrengthCard } from './StrengthCard'
import { RemindersPanel } from './RemindersPanel'
import { TimeZoneField } from './TimeZoneField'
import { Uploads } from './Uploads'
import { YourPosts } from './YourPosts'
import { ZoneList } from './ZoneList'

const TABS = [
  { id: 'about', label: 'About you', icon: 'user' },
  { id: 'audience', label: 'Audience & timing', icon: 'clock' },
  { id: 'voice', label: 'Voice & posts', icon: 'nib' },
  { id: 'connections', label: 'Connections', icon: 'globe' },
  { id: 'account', label: 'Account', icon: 'sliders' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[]
/** Old tab links keep working (the "Fix key" link, bookmarks): tab → its new home + section. */
const MOVED: Record<string, [TabId, string?]> = {
  resume: ['about', 'resume'],
  when: ['audience', 'reminders'],
  ai: ['connections', 'free-key'],
  github: ['connections', 'github'],
}
type TabId = (typeof TABS)[number]['id']

/**
 * Profile (DESIGN.md §4.4; five sections since 21 Nov 2026): everything about you, editable;
 * optional things fold away. A settings layout (29 Nov 2026): the sections in a list down the
 * left on a computer, a row of pills on a phone. The open section lives in the
 * address (`?tab=audience`), so Back works and other screens can link straight to one.
 * Only the open tab is mounted, so each loads its data when you open it.
 */
export function ProfilePage() {
  const me = useMe()
  const navigate = useNavigate()
  const back = useContext(BehindProfile)
  const [params, setParams] = useSearchParams()
  const asked = params.get('tab') ?? ''
  const [tab, movedTo] = MOVED[asked] ?? [TABS.find((t) => t.id === asked)?.id ?? 'about']
  // `?section=` comes from the strength card's links (FR-53): a field or a folded section.
  const section = params.get('section') ?? movedTo
  const wide = useMedia('(min-width: 768px)')
  const current = TABS.find((t) => t.id === tab)!

  // Scroll to the section (unfolding it), and put the cursor in it if it's a field. The tab's
  // data may still be loading, so look for it a few times.
  useEffect(() => {
    if (!section) return
    let tries = 0
    const t = setInterval(() => {
      const el = document.getElementById(section)
      if (!el && ++tries < 40) return
      clearInterval(t)
      if (!el) return
      if (el instanceof HTMLDetailsElement) el.open = true
      const fold = el.closest('details')
      if (fold) fold.open = true
      el.scrollIntoView?.({ block: 'center' })
      if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)
        el.focus({ preventScroll: true })
    }, 50)
    return () => clearInterval(t)
  }, [section])

  const trigger = (t: (typeof TABS)[number]) => (
    <TabsPrimitive.Trigger
      key={t.id}
      value={t.id}
      className={cn(
        'flex min-h-9 flex-none items-center gap-3 text-sm whitespace-nowrap transition-colors duration-(--duration) ease-(--ease) focus-visible:outline-none',
        wide
          ? 'rounded-control px-3 text-left text-ink hover:bg-sunken focus-visible:bg-sunken data-[state=active]:bg-sunken'
          : 'rounded-full border border-line px-4 text-muted focus-visible:border-ink data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:font-semibold data-[state=active]:text-on-primary',
      )}
    >
      {wide && <Icon name={t.icon} className="size-4 text-muted" />}
      {t.label}
    </TabsPrimitive.Trigger>
  )

  return (
    // A floating settings window over the page you were on (29 Nov 2026, product owner, after
    // Claude's Settings): a title row with Close, the sections in a list on the left and the
    // open one on the right, each side scrolling on its own. A phone gets it full screen with a
    // row of pills. Escape, Close or a click outside goes back to the page behind.
    <Dialog open onOpenChange={(open) => !open && navigate(back)}>
      <DialogContent
        aria-describedby={undefined}
        className="flex h-dvh w-full max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:max-w-none md:h-[min(820px,calc(100dvh-4rem))] md:w-[min(1100px,calc(100vw-4rem))] md:rounded-panel"
      >
        <header className="flex flex-none flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-line py-4 pr-14 pl-5">
          <DialogTitle className="text-lg">Profile</DialogTitle>
          {me.data && <p className="min-w-0 truncate text-sm text-muted">{me.data.email}</p>}
        </header>
        <Tabs
          value={tab}
          onValueChange={(v) => setParams(v === 'about' ? {} : { tab: v }, { replace: true })}
          orientation={wide ? 'vertical' : 'horizontal'}
          className="min-h-0 flex-1 gap-0 md:flex-row"
        >
          <TabsPrimitive.List
            aria-label="Profile sections"
            className={cn(
              'flex',
              wide
                ? 'w-60 flex-none flex-col gap-0.5 overflow-y-auto border-r border-line p-3'
                : 'flex-none gap-1.5 overflow-x-auto px-4 pt-3 pb-2 [scrollbar-width:none]',
            )}
          >
            {/* Two groups, like Claude's: what Voxlace knows, then how it connects. */}
            {TABS.slice(0, 3).map(trigger)}
            {wide && <hr aria-hidden="true" className="mx-3 my-2 border-line" />}
            {TABS.slice(3).map(trigger)}
          </TabsPrimitive.List>

          <div className="relative min-h-0 min-w-0 flex-1 overflow-y-auto px-4 pt-4 pb-10 md:px-8 md:pt-6">
            <h2 className="text-lg font-semibold tracking-tight max-md:sr-only">{current.label}</h2>
            {tab === 'about' && <StrengthCard />}
            <TabsContent value="about">
              <Intro>
                What Voxlace knows about you. Drafts use the summary card, never guesses.
              </Intro>
              <ZoneList />
              <TimeZoneField />
              <AboutYou />
              <details
                id="resume"
                className="group mt-8 scroll-mt-6 rounded-panel border border-line px-4 py-1 open:pb-4"
              >
                <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-sm font-semibold">
                  <span
                    aria-hidden="true"
                    className="transition-transform duration-(--duration) group-open:rotate-90"
                  >
                    ›
                  </span>
                  Resume and portfolio
                  <span className="ml-auto font-normal text-muted">Optional</span>
                </summary>
                <Intro>
                  What you check here can go into your summary card, so drafts know your work.
                </Intro>
                <Uploads />
              </details>
            </TabsContent>

            <TabsContent value="audience">
              <Intro>
                Who reads you on each platform and where they live. When you approve a draft with a
                day, Voxlace picks the hour from this.
              </Intro>
              <ZoneList />
              <PlatformSwitch>
                {(p) => <AudiencePanel platform={p} label={LABEL[p]} />}
              </PlatformSwitch>
              <section
                id="reminders"
                aria-labelledby="reminders-title"
                className="mt-10 scroll-mt-6"
              >
                <h2 id="reminders-title" className="font-semibold">
                  Check-in reminders
                </h2>
                <Intro>
                  A nudge to check in, so there is something to post about. It shows in the bell;
                  Voxlace sends no email.
                </Intro>
                <RemindersPanel />
              </section>
            </TabsContent>

            <TabsContent value="voice">
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <Intro>Your voice per platform, and the posts it's learned from.</Intro>
                <Link
                  id="import-posts"
                  to="/import"
                  className="inline-flex min-h-10 items-center rounded-full border border-edge px-4 text-sm"
                  data-button
                >
                  Import posts
                </Link>
              </div>
              <div className="mt-4">
                <YourPosts />
              </div>
            </TabsContent>

            <TabsContent value="connections">
              <Connections />
            </TabsContent>

            <TabsContent value="account">
              <AccountSettings />
            </TabsContent>
          </div>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}

function Intro({ children }: { children: React.ReactNode }) {
  return <p className="mt-4 text-sm text-muted">{children}</p>
}

/**
 * X · LinkedIn · Telegram above one platform's panel. A panel stays mounted (hidden) once
 * opened, so switching platforms to compare doesn't throw away unsaved edits.
 */
function PlatformSwitch({ children }: { children: (p: Platform) => React.ReactNode }) {
  const [platform, setPlatform] = useState<Platform>('x')
  const [opened, setOpened] = useState<Platform[]>(['x'])
  return (
    <div id="audience" className="mt-4 scroll-mt-6">
      <div role="group" aria-label="Platform" className="flex flex-wrap gap-2">
        {PLATFORMS.map((p) => (
          <Chip
            key={p}
            on={platform === p}
            onClick={() => {
              setPlatform(p)
              if (!opened.includes(p)) setOpened([...opened, p])
            }}
          >
            {LABEL[p]}
          </Chip>
        ))}
      </div>
      {opened.map((p) => (
        <div key={p} hidden={p !== platform}>
          {children(p)}
        </div>
      ))}
    </div>
  )
}
