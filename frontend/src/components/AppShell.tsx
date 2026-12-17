import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { sweep } from '../lib/attachments'
import { NavLink, Outlet, useLocation, useRoutes, type Location } from 'react-router'
import { backgroundPages, PROFILE } from '../appRoutes'
import { BehindProfile } from '../lib/profileWindow'
import { useMe, useNotifications, useSetTimezone } from '../api/me'
import { recordVisitOnce } from '../api/admin'
import type { Notifications } from '../api/types'
import { remember, remembered, rememberedNumber, rememberNumber } from '../lib/storage'
import { useMedia } from '../lib/useMedia'
import { iconButtonSm, navItem, navItemOn } from '../lib/ui'
import { cn } from '../lib/utils'
import { LABEL, PLATFORMS } from '../lib/platforms'
import { applyTheme, nextTheme, savedTheme, type Theme } from '../lib/theme'
import { StrengthRing } from './StrengthRing'
import { ChatList, ChatTitleMenu } from './ChatList'
import { Icon, type IconName } from './Icon'
import { needsAction, NotificationsPanel, useUnreadAttention } from './NotificationsPanel'
import { PlatformMark } from './PlatformMark'
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from './ui/sheet'
import { LogoMark, Wordmark } from './Logo'
import { Kbd, Tooltip } from './ui/tooltip'
import { CommandBar, MOD, useCommandShortcuts } from './CommandBar'
import { DoneNotice } from './DoneNotice'
import { useUnseenReplies } from './FeedbackPanel'
import { TopBar, TopBarProvider, useChatId } from './TopBar'

// The icon shows where a click takes you: a moon in light mode, a sun in dark mode.
const THEME_ICON: Record<Theme, IconName> = { light: 'moon', dark: 'sun' }
const NEXT: Record<Theme, Theme> = { light: 'dark', dark: 'light' }
const COLLAPSED_KEY = 'voxlace-sidebar-collapsed'
const DRAFTS_OPEN_KEY = 'voxlace-drafts-open'
const WIDTH_KEY = 'voxlace-sidebar-width'
/** The sidebar's width range when you drag its edge; dragging past MIN collapses it. */
export const SIDEBAR = { min: 208, max: 420, initial: 260, rail: 72, collapseBelow: 160 }
const TZ_SENT_KEY = 'voxlace-timezone-sent'

/**
 * DESIGN.md §2 (decided 22 Oct 2026; restyled 20 Nov 2026; bell only, 21 Nov 2026). Left: a
 * flat, full-height sidebar with New chat, the chat history, Drafts → X · LinkedIn · Telegram,
 * Calendar, and at the bottom the collapse button and the avatar → Profile. Notifications and
 * missed posts open from a bell, at every width, so the page keeps its room. Mobile: a top bar
 * whose ☰ holds everything (owner, 11 Dec 2026: no bottom tab bar, so the box sits on the keyboard).
 */
export function AppShell() {
  const [theme, setTheme] = useState<Theme | null>(savedTheme)
  const [collapsed, setCollapsed] = useState(() => remembered(COLLAPSED_KEY, false))
  const [width, setWidth] = useState(() => clampWidth(rememberedNumber(WIDTH_KEY, SIDEBAR.initial)))
  const me = useMe()
  const replies = useUnseenReplies()
  const notifications = useNotifications().data
  const count = needsAction(notifications)
  useSendTimezoneOnce(me.data?.id, me.data?.timezone)
  // Old attachment files in this browser go: 30 days, or a day if never sent (FR-58).
  useEffect(() => void sweep().catch(() => {}), [])
  // One visit per tab, so admins can count active people (FR-57).
  const admitted = me.data?.admitted
  useEffect(() => {
    if (admitted) recordVisitOnce()
  }, [admitted])
  const behind = usePageBehindProfile()
  const chatId = useChatId(behind?.pathname)
  const [goOpen, setGoOpen] = useState(false)
  useCommandShortcuts(useCallback(() => setGoOpen((o) => !o), []))

  // Follows the system theme live, so the icon is right after the OS switches too.
  const systemDark = useMedia('(prefers-color-scheme: dark)')
  const current: Theme = theme ?? (systemDark ? 'dark' : 'light')
  const name = (me.data?.email ?? '').split('@')[0] || 'You'
  const themeLabel = `Theme: ${current}. Switch to ${NEXT[current]}`

  const switchTheme = useCallback(() => {
    setTheme((t) => {
      const next = nextTheme(t)
      applyTheme(next)
      return next
    })
  }, [])

  const goButton = (
    <Tooltip
      content={
        <>
          Go to anything <Kbd>{MOD}</Kbd>
          <Kbd>K</Kbd>
        </>
      }
    >
      <button
        type="button"
        onClick={() => setGoOpen(true)}
        aria-label="Go to anything"
        aria-keyshortcuts="Control+K Meta+K"
        className={iconButtonSm}
      >
        <Icon name="search" />
      </button>
    </Tooltip>
  )

  function toggleCollapsed() {
    setCollapsed((c) => {
      remember(COLLAPSED_KEY, !c)
      return !c
    })
  }

  const themeButton = (
    <Tooltip content={themeLabel}>
      <button type="button" onClick={switchTheme} aria-label={themeLabel} className={iconButtonSm}>
        <Icon name={THEME_ICON[current]} />
      </button>
    </Tooltip>
  )

  // Outside the card, at the top of the page (owner, 10 Dec 2026, after ScholarXIV).
  const collapseButton = (
    <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
      <button
        type="button"
        onClick={toggleCollapsed}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className={iconButtonSm}
      >
        <Icon name="panel" />
      </button>
    </Tooltip>
  )

  return (
    <div
      className="min-h-screen md:grid"
      // The width is yours (drag the sidebar's edge), so it can't be a fixed class.
      style={{ gridTemplateColumns: `${collapsed ? SIDEBAR.rail : width}px minmax(0, 1fr)` }}
    >
      {/* Keyboard users jump past the sidebar (WCAG 2.4.1). */}
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      {/* A floating card inset from the page's edges (owner, 10 Dec 2026, after ScholarXIV):
          the wordmark and the theme on top, the workspace, your chats scrolling on their own,
          and you at the foot. The button that folds it sits outside it, at the top of the
          page. Drag its right edge to make it wider or narrower. */}
      <aside className="sticky top-0 hidden h-screen py-2 pl-2 md:block">
        {!collapsed && (
          <Resizer
            width={width}
            onWidth={setWidth}
            onCollapse={() => {
              remember(COLLAPSED_KEY, true)
              setCollapsed(true)
            }}
          />
        )}
        <div className="flex h-full flex-col overflow-hidden rounded-panel border border-line bg-sidebar shadow-card">
          <div
            className={cn(
              'flex flex-none items-center pt-4 pb-1',
              collapsed ? 'flex-col gap-3 px-2' : 'justify-between pr-3 pl-5',
            )}
          >
            <span className="text-ink">
              {collapsed ? <LogoMark className="size-7" /> : <Wordmark className="h-6 w-auto" />}
            </span>
            <div className={cn('flex items-center gap-0.5', collapsed && 'flex-col')}>
              {count > 0 && <Bell notifications={notifications} />}
              {!collapsed && themeButton}
            </div>
          </div>

          {/* Workspace and Chats scroll together, so an open Drafts pushes the chats down instead
              of squeezing them (owner, 10 Dec 2026, like ScholarXIV). */}
          <nav aria-label="Main" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-2">
            <div className={cn('flex-none pt-5', collapsed ? 'px-2' : 'px-2.5')}>
              {!collapsed && (
                <h2 className="px-2.5 pb-1.5 text-xs font-semibold text-muted">Workspace</h2>
              )}
              <ul className={cn('flex flex-col gap-0.5', collapsed && 'items-center')}>
                <li>
                  <NavItem to="/" icon="plus" label="New chat" collapsed={collapsed} action />
                </li>
                <li>
                  <SearchItem collapsed={collapsed} onOpen={() => setGoOpen(true)} />
                </li>
                {collapsed && (
                  <li>
                    <NavItem to="/chats" icon="chat" label="Chats" collapsed />
                  </li>
                )}
                <li>
                  <DraftsGroup collapsed={collapsed} />
                </li>
                <li>
                  <NavItem to="/calendar" icon="calendar" label="Calendar" collapsed={collapsed} />
                </li>
                {/* Admin, for admins only. Send feedback moved to Profile → Feedback (17 Dec 2026). */}
                {me.data?.admin_role && (
                  <li>
                    <NavItem to="/admin" icon="shield" label="Admin" collapsed={collapsed} />
                  </li>
                )}
              </ul>
            </div>
            {!collapsed && <ChatsSection />}
          </nav>

          <div className={cn('flex-none p-2', collapsed && 'flex justify-center')}>
            <Tip
              content={replies ? 'Profile: new reply to your feedback' : 'Profile'}
              show={collapsed}
            >
              <NavLink
                to={replies ? '/profile?tab=feedback' : '/profile'}
                className={({ isActive }) =>
                  cn(
                    'flex min-w-0 items-center gap-3 rounded-control p-1.5 transition-colors duration-(--duration) ease-(--ease)',
                    collapsed ? 'justify-center' : 'w-full pr-3',
                    isActive ? 'bg-sunken' : 'hover:bg-sunken',
                  )
                }
              >
                <ReplyDot show={replies > 0}>
                  <StrengthRing>
                    <span
                      aria-hidden="true"
                      className="grid size-8 flex-none place-items-center rounded-full bg-primary text-sm font-semibold text-on-primary"
                    >
                      {name.charAt(0).toUpperCase()}
                    </span>
                  </StrengthRing>
                </ReplyDot>
                <span className={collapsed ? 'sr-only' : 'min-w-0 leading-tight'}>
                  <span className="block truncate text-sm font-semibold">{name}</span>
                  <ProfileLine replies={replies} />
                </span>
              </NavLink>
            </Tip>
          </div>
        </div>
      </aside>

      {/* Mobile (owner, 6 Dec 2026): ☰ (your chats), the wordmark (in a chat, its title and
          menu), the bell when something needs you, and search. The theme toggle is in ☰. */}
      <header className="sticky top-0 z-10 flex items-center gap-1 bg-paper py-2 pr-4 pl-2 md:hidden">
        <PhoneMenu theme={current} onSwitchTheme={switchTheme} name={name} />
        {chatId ? (
          <ChatTitleMenu chatId={chatId} className="min-w-0" />
        ) : (
          <Wordmark className="ml-1 h-5 w-auto text-ink" />
        )}
        <div className="ml-auto flex flex-none items-center gap-1">
          {count > 0 && <Bell notifications={notifications} />}
          {goButton}
        </div>
      </header>

      <main
        id="main"
        tabIndex={-1}
        // clip: nothing on a page can make it wider than the screen (owner, 6 Dec 2026); unlike
        // hidden, it keeps the sticky top bar working.
        className="relative min-w-0 overflow-x-clip bg-paper outline-none"
      >
        <TopBarProvider>
          <TopBar path={behind?.pathname} lead={collapseButton} />
          {/* Profile floats over the page you were on (DESIGN §4.7), like Claude's Settings. */}
          {behind && <PageBehind location={behind} />}
          <BehindProfile.Provider value={behind ? behind.pathname + behind.search : '/'}>
            {/* While the next page downloads, the one you're on stays in view (the router
                navigates in a transition), so this blank only shows on the very first page. */}
            <Suspense fallback={null}>
              <Outlet />
            </Suspense>
          </BehindProfile.Provider>
        </TopBarProvider>
      </main>

      <DoneNotice />
      <CommandBar open={goOpen} onOpenChange={setGoOpen} onSwitchTheme={switchTheme} />
    </div>
  )
}

/**
 * The browser's zone is sent on first use (docs/API.md PATCH /me) while the account still
 * says UTC, once per account and browser. It counts as sent only when the server accepts it,
 * so a failed or refused request is tried again next time.
 */
function useSendTimezoneOnce(userId: string | undefined, saved: string | undefined) {
  const setZone = useSetTimezone()
  useEffect(() => {
    const browser = Intl.DateTimeFormat().resolvedOptions().timeZone
    const key = `${TZ_SENT_KEY}:${userId}`
    if (!userId || saved !== 'UTC' || !browser || browser === 'UTC' || remembered(key, false))
      return
    setZone.mutate(browser, { onSuccess: () => remember(key, true) })
    // setZone is a new object each render; only the account and its saved zone decide.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, saved])
}

/**
 * A sidebar place. `action` (New chat) is something you do, not where you are, so it never
 * shows as the current page.
 */
function NavItem({
  to,
  icon,
  label,
  collapsed,
  action = false,
}: {
  to: string
  icon: IconName
  label: string
  collapsed: boolean
  action?: boolean
}) {
  return (
    <Tip content={label} show={collapsed}>
      <NavLink
        to={to}
        end={action}
        className={({ isActive }) =>
          cn(navItem, collapsed && 'size-10 justify-center px-0', isActive && !action && navItemOn)
        }
      >
        <Icon name={icon} className="size-[18px] flex-none" />
        <span className={collapsed ? 'sr-only' : 'truncate'}>{label}</span>
      </NavLink>
    </Tip>
  )
}

/**
 * Drafts opens to X, LinkedIn and Telegram, one row each with its logo and name, listed like
 * the chats (DESIGN.md §2; beta feedback, 10 Dec 2026). Open or shut is remembered per browser.
 */
function DraftsGroup({ collapsed }: { collapsed: boolean }) {
  const onDrafts = useLocation().pathname.startsWith('/drafts')
  const [open, setOpen] = useState(() => remembered(DRAFTS_OPEN_KEY, true))
  if (collapsed)
    return (
      <Tooltip content="Drafts" side="right">
        <NavLink
          to="/drafts/x"
          className={cn(navItem, 'size-10 justify-center px-0', onDrafts && navItemOn)}
        >
          <Icon name="drafts" className="size-[18px] flex-none" />
          <span className="sr-only">Drafts</span>
        </NavLink>
      </Tooltip>
    )
  return (
    <div className="flex-none">
      <button
        type="button"
        aria-expanded={open}
        aria-controls="drafts-platforms"
        onClick={() => {
          remember(DRAFTS_OPEN_KEY, !open)
          setOpen(!open)
        }}
        className={cn(navItem, onDrafts && !open && navItemOn)}
      >
        <Icon name="drafts" className="size-[18px] flex-none" />
        Drafts
        <Icon name={open ? 'chevron-down' : 'chevron-right'} className="ml-auto size-4" />
      </button>
      {open && (
        <ul id="drafts-platforms" className="mt-0.5 mb-1 flex flex-col gap-0.5 pl-[30px]">
          {PLATFORMS.map((p) => (
            <li key={p}>
              <NavLink
                to={`/drafts/${p}`}
                aria-label={`${LABEL[p]} drafts`}
                className={({ isActive }) => cn(navItem, isActive && navItemOn)}
              >
                <PlatformMark platform={p} className="size-[18px] flex-none" />
                <span className="truncate">{LABEL[p]}</span>
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const clampWidth = (w: number) =>
  Math.min(SIDEBAR.max, Math.max(SIDEBAR.min, Number.isFinite(w) ? w : SIDEBAR.initial))

/**
 * The sidebar's right edge, a separator you drag (or move with the arrow keys) to set its
 * width between SIDEBAR.min and .max. Dragging well past the minimum collapses it to the rail;
 * a double-click puts it back to the usual width. The width is remembered per browser.
 */
function Resizer({
  width,
  onWidth,
  onCollapse,
}: {
  width: number
  onWidth: (w: number) => void
  onCollapse: () => void
}) {
  const [dragging, setDragging] = useState(false)
  const last = useRef(width)
  last.current = width
  const set = (w: number) => {
    const next = clampWidth(w)
    onWidth(next)
    rememberNumber(WIDTH_KEY, next)
  }
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize sidebar"
      aria-valuenow={width}
      aria-valuemin={SIDEBAR.min}
      aria-valuemax={SIDEBAR.max}
      tabIndex={0}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture?.(e.pointerId)
        setDragging(true)
      }}
      onPointerMove={(e) => {
        if (!dragging) return
        // The sidebar starts at the window's left edge, so the pointer's x is its width.
        if (e.clientX >= SIDEBAR.collapseBelow) onWidth(clampWidth(e.clientX))
      }}
      onPointerUp={(e) => {
        if (!dragging) return
        setDragging(false)
        if (e.clientX < SIDEBAR.collapseBelow) onCollapse()
        else set(e.clientX)
      }}
      onDoubleClick={() => set(SIDEBAR.initial)}
      onKeyDown={(e) => {
        const step = e.shiftKey ? 48 : 16
        const to: Record<string, number> = {
          ArrowLeft: last.current - step,
          ArrowRight: last.current + step,
          Home: SIDEBAR.min,
          End: SIDEBAR.max,
        }
        if (!(e.key in to)) return
        e.preventDefault()
        set(to[e.key])
      }}
      className={cn(
        'group absolute inset-y-0 -right-1.5 z-30 w-3 cursor-col-resize touch-none outline-none',
        dragging && 'select-none',
      )}
    >
      {/* A hairline that thickens on hover, drag and keyboard focus. */}
      <span
        aria-hidden="true"
        className={cn(
          'absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 transition-colors duration-(--duration) ease-(--ease) group-hover:bg-edge group-focus-visible:bg-ink',
          dragging && 'bg-ink',
        )}
      />
    </div>
  )
}

/**
 * Your chats as their own section under the workspace (owner, 10 Dec 2026, after ScholarXIV):
 * a "Chats" heading, then the recent chats. It scrolls with the workspace above it, as one
 * list. No refresh button (owner, 11 Dec 2026): the list updates itself.
 */
function ChatsSection() {
  return (
    <div className="mt-5">
      <h2 className="px-5 pb-1 text-xs font-semibold text-muted">Chats</h2>
      <div className="px-2.5">
        <ChatList id="chats-recent" bare />
      </div>
    </div>
  )
}

/** Search opens Go to anything (⌘K), as a row like the places around it. */
function SearchItem({ collapsed, onOpen }: { collapsed: boolean; onOpen: () => void }) {
  return (
    <Tip content="Search" show={collapsed}>
      <button
        type="button"
        onClick={onOpen}
        aria-keyshortcuts="Control+K Meta+K"
        className={cn('group/search', navItem, collapsed && 'size-10 justify-center px-0')}
      >
        <Icon name="search" className="size-[18px] flex-none" />
        <span className={collapsed ? 'sr-only' : 'truncate'}>Search</span>
        {!collapsed && (
          <span
            aria-hidden="true"
            className="ml-auto flex gap-0.5 opacity-0 transition-opacity duration-(--duration) group-hover/search:opacity-100 group-focus-visible/search:opacity-100"
          >
            <Kbd>{MOD}</Kbd>
            <Kbd>K</Kbd>
          </span>
        )}
      </button>
    </Tip>
  )
}

/**
 * The phone's ☰ (DESIGN.md §2; like ChatGPT's, owner, 11 Dec 2026): phones have no sidebar and
 * no tab bar, so everything is here. New chat first, then Drafts for each app and Calendar, your
 * chats under them (the list scrolls), and at the foot your avatar and name → Profile (owner,
 * 11 Dec 2026). The theme sits beside ✕. It closes when you go somewhere.
 */
function PhoneMenu({
  theme,
  onSwitchTheme,
  name,
}: {
  theme: Theme
  onSwitchTheme: () => void
  name: string
}) {
  const [open, setOpen] = useState(false)
  const admin = Boolean(useMe().data?.admin_role)
  const replies = useUnseenReplies()
  const where = useLocation()
  const page = where.pathname + where.search
  const last = useRef(page)
  useEffect(() => {
    if (last.current !== page) setOpen(false)
    last.current = page
  }, [page])
  const row = ({ isActive }: { isActive: boolean }) =>
    cn(navItem, 'min-h-11 text-md', isActive && navItemOn)
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger aria-label="Menu" className={cn(iconButtonSm, 'size-10 text-ink')}>
        <Icon name="menu" />
      </SheetTrigger>
      <SheetContent
        side="left"
        className="w-[75%] max-w-80 gap-0 bg-sidebar p-0"
        // Focus the panel, not its first link, so nothing lights up the moment it opens.
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
      >
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <SheetDescription className="sr-only">
          New chat, your drafts, the calendar, your chats and Profile.
        </SheetDescription>
        <Wordmark className="mt-5 mb-3 ml-5 h-5 w-auto flex-none self-start text-ink" />
        <nav
          aria-label="Main"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-4"
        >
          <NavLink
            to="/"
            end
            className="mb-2 flex min-h-11 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-on-primary"
          >
            <Icon name="plus" className="size-[18px]" />
            New chat
          </NavLink>
          <ul className="flex flex-col gap-0.5">
            {PLATFORMS.map((p) => (
              <li key={p}>
                <NavLink to={`/drafts/${p}`} className={row}>
                  <PlatformMark platform={p} className="size-5 flex-none" />
                  {LABEL[p]} drafts
                </NavLink>
              </li>
            ))}
            <li>
              <NavLink to="/calendar" className={row}>
                <Icon name="calendar" className="size-5 flex-none" />
                Calendar
              </NavLink>
            </li>
            {admin && (
              <li>
                <NavLink to="/admin" className={row}>
                  <Icon name="shield" className="size-5 flex-none" />
                  Admin
                </NavLink>
              </li>
            )}
          </ul>
          <h2 className="mt-5 mb-1 px-2.5 text-xs font-semibold text-muted">Chats</h2>
          <ChatList bare />
        </nav>
        <div className="flex-none border-t border-line px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
          <NavLink
            to={replies ? '/profile?tab=feedback' : '/profile'}
            className="flex min-h-12 min-w-0 items-center gap-3 rounded-control p-1.5 pr-3"
          >
            <ReplyDot show={replies > 0}>
              <StrengthRing>
                <span
                  aria-hidden="true"
                  className="grid size-9 flex-none place-items-center rounded-full bg-primary text-sm font-semibold text-on-primary"
                >
                  {name.charAt(0).toUpperCase()}
                </span>
              </StrengthRing>
            </ReplyDot>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-sm font-semibold">{name}</span>
              <ProfileLine replies={replies} />
            </span>
          </NavLink>
        </div>
        {/* Beside ✕ at the top, where the desktop sidebar has it (owner, 10 Dec 2026). */}
        <button
          type="button"
          onClick={onSwitchTheme}
          aria-label={theme === 'light' ? 'Dark mode' : 'Light mode'}
          className={cn(iconButtonSm, 'absolute top-3 right-13 size-9 text-ink')}
        >
          <Icon name={THEME_ICON[theme]} className="size-[18px]" />
        </button>
      </SheetContent>
    </Sheet>
  )
}

/** Notifications and missed posts live behind a bell (DESIGN.md §2). */
function Bell({ notifications, className }: { notifications?: Notifications; className?: string }) {
  // The number is what needs you and you haven't read (this browser); the bell itself stays
  // while anything needs you, so a read item is never out of reach (DESIGN.md §2).
  const unread = useUnreadAttention(notifications)
  const label = !unread
    ? 'Notifications'
    : unread === 1
      ? '1 thing needs you'
      : `${unread} things need you`
  return (
    <Sheet>
      <SheetTrigger
        aria-label={label}
        className={cn(
          'relative grid size-9 place-items-center rounded-control text-ink hover:bg-sunken',
          className,
        )}
      >
        <Icon name="bell" />
        {/* Neutral, never amber (owner, 30 Nov 2026): white on black in light, black on white in dark. */}
        {unread > 0 && (
          <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-xs leading-4 font-semibold text-on-primary">
            {unread}
          </span>
        )}
      </SheetTrigger>
      {/* Full width on a phone, 360px from 640px up (DESIGN.md §2, 30 Nov 2026). */}
      <SheetContent
        className="w-full gap-0 p-0 outline-none sm:w-[360px] sm:max-w-none"
        // Focus the panel, not its first button: a tooltip on Send now would cover the
        // first card's time. Tab then goes into the cards.
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
      >
        <div className="flex items-center gap-2.5 px-4 pt-4 pb-2.5 pr-12">
          <Icon name="bell" className="size-5" />
          <SheetTitle className="text-xl tracking-tight">Notifications</SheetTitle>
          <SheetDescription className="sr-only">
            Posts that need you, what's coming up and what went out.
          </SheetDescription>
        </div>
        <NotificationsPanel />
      </SheetContent>
    </Sheet>
  )
}

/** A tooltip only when the label is hidden (the collapsed rail); otherwise just the child. */
function Tip({
  content,
  show,
  children,
}: {
  content: string
  show: boolean
  children: React.ReactElement
}) {
  // The tooltip sits on a wrapper: NavLink's className is a function, which the tooltip's
  // trigger can't merge into.
  return show ? (
    <Tooltip content={content} side="right">
      <span className="flex justify-center">{children}</span>
    </Tooltip>
  ) : (
    children
  )
}

/**
 * While Profile is open: the last page you were on (New chat when Profile was opened
 * directly), so it stays in view behind the floating Profile window. Otherwise null.
 */
function usePageBehindProfile(): Location | null {
  const location = useLocation()
  const [last, setLast] = useState<Location | null>(null)
  const onProfile = location.pathname === PROFILE
  useEffect(() => {
    if (!onProfile) setLast(location)
  }, [onProfile, location])
  if (!onProfile) return null
  return last ?? { ...location, pathname: '/', search: '', hash: '' }
}

function PageBehind({ location }: { location: Location }) {
  return <Suspense fallback={null}>{useRoutes(backgroundPages, location)}</Suspense>
}

/**
 * Under your name in the sidebar and the phone menu: "Profile & settings", or, when the team
 * has answered your feedback, that (17 Dec 2026: feedback moved to Profile, so the reply
 * signal moved to the way in).
 */
function ProfileLine({ replies }: { replies: number }) {
  return replies > 0 ? (
    <span className="block text-xs text-thread">New reply to your feedback</span>
  ) : (
    <span className="block text-xs text-muted">Profile &amp; settings</span>
  )
}

/** A small dot on the avatar while a reply from the team is unread. */
function ReplyDot({ show, children }: { show: boolean; children: React.ReactNode }) {
  return (
    <span className="relative flex-none">
      {children}
      {show && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-primary ring-2 ring-sidebar"
        />
      )}
    </span>
  )
}
