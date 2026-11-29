import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { useThread } from '../api/threads'
import { cn } from '../lib/utils'

const TITLES: Record<string, string> = {
  '/import': 'Import posts',
  '/checkins': 'Past check-ins',
  '/drafts/x': 'X drafts',
  '/drafts/linkedin': 'LinkedIn drafts',
  '/drafts/telegram': 'Telegram drafts',
  '/calendar': 'Calendar',
  '/profile': 'Profile & settings',
  '/status': 'Status',
}

/** The page's name for the top bar: a chat's own title, else the place. New chat has none. */
function usePageTitle(): string {
  const { pathname } = useLocation()
  const chatId = /^\/chat\/([^/]+)/.exec(pathname)?.[1]
  const thread = useThread(chatId)
  if (chatId) return thread.data?.title ?? ''
  return TITLES[pathname] ?? ''
}

/**
 * The bar at the top of the content column on wide screens (DESIGN.md §2): a fixed 56px
 * strip that holds the page's name while the page scrolls under it, like claude.ai's. It
 * blends into the page at the top and shows a hairline once something has scrolled under it.
 * Phones have their own header in AppShell.
 */
export function TopBar() {
  const title = usePageTitle()
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <div
      data-testid="top-bar"
      className={cn(
        'sticky top-0 z-20 hidden h-14 items-center border-b bg-paper px-6 transition-colors duration-(--duration) ease-(--ease) md:flex',
        scrolled ? 'border-line' : 'border-transparent',
      )}
    >
      <p className="min-w-0 truncate text-sm text-ink">{title}</p>
    </div>
  )
}
