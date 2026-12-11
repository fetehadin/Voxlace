import { useCallback, useEffect, useRef, useState } from 'react'
import { sweep } from '../lib/attachments'
import { NavLink, Outlet, useLocation, useRoutes, type Location } from 'react-router'
import { backgroundPages, PROFILE } from '../appRoutes'
import { BehindProfile } from '../lib/profileWindow'
import { useMe, useNotifications, useSetTimezone } from '../api/me'
import { recordVisitOnce } from '../api/admin'
import { useThreads } from '../api/threads'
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
import { FeedbackDialog } from './FeedbackDialog'
import { TopBar, TopBarProvider, useChatId } from './TopBar'

// The icon shows where a click takes you: a moon in light mode, a sun in dark mode.
const THEME_ICON: Record<Theme, IconName> = { light: 'moon', dark: 'sun' }
const NEXT: Record<Theme, Theme> = { light: 'dark', dark: 'light' }
const COLLAPSED_KEY = 'voxlace-sidebar-collapsed'
const DRAFTS_OPEN_KEY = 'voxlace-drafts-open'
const CHATS_OPEN_KEY = 'voxlace-chats-open'
const WIDTH_KEY = 'voxlace-sidebar-width'
/** The sidebar's width range when you drag its edge; dragging past MIN collapses it. */
export const SIDEBAR = { min: 208, max: 420, initial: 260, rail: 64, collapseBelow: 160 }
const TZ_SENT_KEY = 'voxlace-timezone-sent'

/**
 * DESIGN.md §2 (decided 22 Oct 2026; restyled 20 Nov 2026; bell only, 21 Nov 2026). Left: a
 * flat, full-height sidebar with New chat, the chat history, Drafts → X · LinkedIn · Telegram,
 * Calendar, and at the bottom the collapse button and the avatar → Profile. Notifications and
 * missed posts open from a bell, at every width, so the page keeps its room. Mobile: a top bar
 * and a bottom tab bar.
 */
export function AppShell() {
  const [theme, setTheme] = useState<Theme | null>(savedTheme)
  const [collapsed, setCollapsed] = useState(() => remembered(COLLAPSED_KEY, false))
  const [width, setWidth] = useState(() => clampWidth(rememberedNumber(WIDTH_KEY, SIDEBAR.initial)))
  const me = useMe()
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
      {/* Flush with the page's edge, square corners (owner, 30 Nov 2026); drag its right edge
          to make it wider or narrower. */}
      <aside className="sticky top-0 hidden h-screen border-r border-line bg-sidebar md:block">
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
        <div className="flex h-full flex-col overflow-hidden">
          <div
            className={cn(
              'flex items-center border-b border-line px-3 py-3',
              collapsed ? 'flex-col gap-2' : 'justify-between pl-4',
            )}
          >
            <span className="text-ink">
              {collapsed ? <LogoMark className="size-6" /> : <Wordmark className="h-6 w-auto" />}
            </span>
            <div className={cn('flex items-center gap-1', collapsed && 'flex-col')}>
              {count > 0 && <Bell notifications={notifications} />}
              {goButton}
              {themeButton}
            </div>
          </div>

          {/* Workspace on top, fixed, so the places never move; the chat history fills the
              rest and scrolls on its own (DESIGN.md §2, 30 Nov 2026). */}
          <nav
            aria-label="Main"
            className={cn(
              'flex min-h-0 flex-1 flex-col overflow-y-auto px-2 py-3',
              collapsed && 'items-center',
            )}
          >
            {!collapsed && (
              <h2 className="px-2.5 pb-1 text-xs font-semibold text-muted">Workspace</h2>
            )}
            <ul className={cn('flex flex-none flex-col gap-0.5', collapsed && 'items-center')}>
              <li>
                <NavItem to="/" icon="plus" label="New chat" collapsed={collapsed} action />
              </li>
              <li>
                <ChatsGroup collapsed={collapsed} />
              </li>
              <li>
                <DraftsGroup collapsed={collapsed} />
              </li>
              <li>
                <NavItem to="/calendar" icon="calendar" label="Calendar" collapsed={collapsed} />
              </li>
              {me.data?.admin_role && (
                <li>
                  <NavItem to="/admin" icon="shield" label="Admin" collapsed={collapsed} />
                </li>
              )}
            </ul>
            <div className={cn('mt-auto pt-3', collapsed && 'flex justify-center')}>
              <FeedbackDialog collapsed={collapsed} />
            </div>
          </nav>

          <div
            className={cn('flex gap-1 p-2', collapsed ? 'flex-col items-center' : 'items-center')}
          >
            <Tip content="Profile" show={collapsed}>
              <NavLink
                to="/profile"
                className={({ isActive }) =>
                  cn(
                    'flex min-w-0 flex-1 items-center gap-3 rounded-full p-1.5 transition-colors duration-(--duration) ease-(--ease)',
                    collapsed ? 'justify-center' : 'bg-bubble pr-3',
                    isActive ? 'bg-sunken' : 'hover:bg-sunken',
                  )
                }
              >
                <StrengthRing>
                  <span
                    aria-hidden="true"
                    className="grid size-8 flex-none place-items-center rounded-full bg-primary text-sm font-semibold text-on-primary"
                  >
                    {name.charAt(0).toUpperCase()}
                  </span>
                </StrengthRing>
                <span className={collapsed ? 'sr-only' : 'min-w-0 leading-tight'}>
                  <span className="block truncate text-sm font-semibold">{name}</span>
                  <span className="block text-xs text-muted">Profile &amp; settings</span>
                </span>
              </NavLink>
            </Tip>
            <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-expanded={!collapsed}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                className={iconButtonSm}
              >
                <Icon name={collapsed ? 'expand' : 'collapse'} />
              </button>
            </Tooltip>
          </div>
        </div>
      </aside>

      {/* Mobile (owner, 6 Dec 2026): ☰ (your chats), the wordmark (in a chat, its title and
          menu), the bell when something needs you, and search. The theme toggle is in ☰. */}
      <header className="sticky top-0 z-10 flex items-center gap-1 bg-paper py-2 pr-4 pl-2 md:hidden">
        <PhoneMenu theme={current} onSwitchTheme={switchTheme} />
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
        className="relative min-w-0 overflow-x-clip bg-paper pb-16 outline-none md:pb-0"
      >
        <TopBarProvider>
          <TopBar path={behind?.pathname} />
          {/* Profile floats over the page you were on (DESIGN §4.7), like Claude's Settings. */}
          {behind && <PageBehind location={behind} />}
          <BehindProfile.Provider value={behind ? behind.pathname + behind.search : '/'}>
            <Outlet />
          </BehindProfile.Provider>
        </TopBarProvider>
      </main>

      <DoneNotice />
      <MobileTabs />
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

/** Drafts opens to X · LinkedIn · Telegram (DESIGN.md §2). Remembered per browser. */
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
        <ul
          id="drafts-platforms"
          className="mt-0.5 mb-1 ml-[19px] flex gap-1 border-l border-line pl-2"
        >
          {PLATFORMS.map((p) => (
            <li key={p}>
              <Tooltip content={LABEL[p]}>
                <NavLink
                  to={`/drafts/${p}`}
                  className={({ isActive }) =>
                    cn(
                      'grid size-9 place-items-center rounded-control transition-colors duration-(--duration) ease-(--ease)',
                      isActive ? 'bg-sunken' : 'hover:bg-sunken',
                    )
                  }
                >
                  {/* The logo is the name (product owner, 27 Nov 2026); screen readers hear it. */}
                  <PlatformMark platform={p} className="size-5" />
                  <span className="sr-only">{LABEL[p]} drafts</span>
                </NavLink>
              </Tooltip>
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
 * Chats opens to your recent chats (owner, 30 Nov 2026): a chat you just started shows up at
 * once. The row refreshes the list on hover; All chats and Archived are at its end.
 */
function ChatsGroup({ collapsed }: { collapsed: boolean }) {
  const path = useLocation().pathname
  const onChats = path === '/chats' || path.startsWith('/chat/')
  const [open, setOpen] = useState(() => remembered(CHATS_OPEN_KEY, true))
  const list = useThreads()
  if (collapsed)
    return (
      <Tooltip content="Chats" side="right">
        <NavLink
          to="/chats"
          className={cn(navItem, 'size-10 justify-center px-0', onChats && navItemOn)}
        >
          <Icon name="chat" className="size-[18px] flex-none" />
          <span className="sr-only">Chats</span>
        </NavLink>
      </Tooltip>
    )
  return (
    <div className="flex-none">
      <div className="group/chats relative">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="chats-recent"
          onClick={() => {
            remember(CHATS_OPEN_KEY, !open)
            setOpen(!open)
          }}
          className={cn(navItem, 'pr-16', path === '/chats' && navItemOn)}
        >
          <Icon name="chat" className="size-[18px] flex-none" />
          Chats
          <Icon
            name={open ? 'chevron-down' : 'chevron-right'}
            className="absolute right-2.5 size-4"
          />
        </button>
        <Tooltip content="Refresh chats">
          <button
            type="button"
            aria-label="Refresh chats"
            onClick={() => void list.refetch()}
            className={cn(
              iconButtonSm,
              'absolute top-0.5 right-8 size-8 opacity-0 group-hover/chats:opacity-100 focus-visible:opacity-100',
              list.isFetching && 'animate-spin',
            )}
          >
            <Icon name="refresh" className="size-4" />
          </button>
        </Tooltip>
      </div>
      {open && <ChatList id="chats-recent" />}
    </div>
  )
}

/**
 * The phone's ☰ (DESIGN.md §2, owner, 6 Dec 2026): phones have no sidebar, so this slides in
 * from the left with New chat, your five latest chats, All chats and the theme.
 * It closes when you go somewhere.
 */
function PhoneMenu({ theme, onSwitchTheme }: { theme: Theme; onSwitchTheme: () => void }) {
  const [open, setOpen] = useState(false)
  const admin = Boolean(useMe().data?.admin_role)
  const where = useLocation()
  const page = where.pathname + where.search
  const last = useRef(page)
  useEffect(() => {
    if (last.current !== page) setOpen(false)
    last.current = page
  }, [page])
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger aria-label="Menu" className={cn(iconButtonSm, 'size-10 text-ink')}>
        <Icon name="menu" />
      </SheetTrigger>
      <SheetContent
        side="left"
        className="w-[80%] max-w-xs gap-0 bg-sidebar p-3 pt-4"
        // Focus the panel, not its first link, so nothing lights up the moment it opens.
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          ;(e.currentTarget as HTMLElement).focus()
        }}
      >
        <SheetTitle className="sr-only">Menu</SheetTitle>
        <SheetDescription className="sr-only">
          New chat, your chats and past check-ins.
        </SheetDescription>
        <Wordmark className="mb-4 ml-2 h-5 w-auto self-start text-ink" />
        <NavLink
          to="/"
          end
          className="flex min-h-11 items-center gap-2 rounded-control bg-primary px-3 text-sm font-semibold text-on-primary"
        >
          <Icon name="plus" className="size-[18px]" />
          New chat
        </NavLink>
        {admin && (
          <NavLink to="/admin" className={cn(navItem, 'mt-2')}>
            <Icon name="shield" className="size-[18px] flex-none" />
            Admin
          </NavLink>
        )}
        <FeedbackDialog />
        <h2 className="mt-5 mb-1 px-2.5 text-xs font-semibold text-muted">Chats</h2>
        <ChatList bare />
        <button type="button" onClick={onSwitchTheme} className={cn(navItem, 'mt-auto')}>
          <Icon name={THEME_ICON[theme]} className="size-[18px] flex-none" />
          {theme === 'light' ? 'Dark mode' : 'Light mode'}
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

function MobileTabs() {
  const tabs: Array<{ to: string; label: string; icon: IconName; end?: boolean }> = [
    { to: '/', label: 'Chat', icon: 'chat', end: true },
    { to: '/drafts/x', label: 'Drafts', icon: 'drafts' },
    { to: '/calendar', label: 'Calendar', icon: 'calendar' },
    { to: '/profile', label: 'Profile', icon: 'user' },
  ]
  const path = useLocation().pathname
  // Drafts covers every platform's page; Chat covers New chat and every thread.
  const active = (label: string) =>
    label === 'Drafts'
      ? path.startsWith('/drafts')
      : label === 'Chat' && (path.startsWith('/chat/') || path === '/chats')
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-4 border-t border-line bg-sidebar md:hidden"
    >
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          className={({ isActive }) =>
            cn(
              'flex min-h-14 flex-col items-center justify-center gap-1 text-xs',
              isActive || active(t.label) ? 'font-semibold text-ink' : 'text-muted',
            )
          }
        >
          <Icon name={t.icon} />
          {t.label}
        </NavLink>
      ))}
    </nav>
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
  return useRoutes(backgroundPages, location)
}
