import {
  createContext,
  useContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router'
import { useThread } from '../api/threads'
import { useMedia } from '../lib/useMedia'
import { cn } from '../lib/utils'

type Slot = HTMLDivElement | null
const SlotContext = createContext<[Slot, Dispatch<SetStateAction<Slot>>] | null>(null)

/** Holds the bar's slot so a page anywhere below can put its heading into it. */
export function TopBarProvider({ children }: { children: ReactNode }) {
  const slot = useState<Slot>(null)
  return <SlotContext.Provider value={slot}>{children}</SlotContext.Provider>
}

const WIDE = '(min-width: 768px)'

/**
 * A page's heading and its controls (DESIGN.md §2). On wide screens they live in the fixed
 * top bar, so the page's name never scrolls away and isn't said twice; `className` sets the
 * inner width so the heading lines up with the page's own column. On a phone they sit at the
 * top of the page, under the phone's header.
 */
export function PageBar({ children, className }: { children: ReactNode; className?: string }) {
  const slot = useContext(SlotContext)?.[0] ?? null
  const wide = useMedia(WIDE)
  const inner = (
    <div className={cn('mx-auto flex w-full min-w-0 flex-wrap items-center gap-x-3', className)}>
      {children}
    </div>
  )
  if (wide && slot) return createPortal(inner, slot)
  return <div className="pt-4">{inner}</div>
}

/** The bar's text when the page puts nothing there: a chat's own title. */
function useChatTitle(path?: string): string {
  const here = useLocation().pathname
  const chatId = /^\/chat\/([^/]+)/.exec(path ?? here)?.[1]
  const thread = useThread(chatId)
  return chatId ? (thread.data?.title ?? '') : ''
}

/**
 * The fixed 64px bar at the top of the content column on wide screens, like claude.ai's.
 * Each page puts its bold heading and controls into it with <PageBar>; a chat shows its
 * title (`path`: the page behind Profile while it is open). It blends into the page at the top and shows a hairline once something has
 * scrolled under it. Phones have their own header in AppShell.
 */
export function TopBar({ path }: { path?: string }) {
  const setSlot = useContext(SlotContext)?.[1]
  const chatTitle = useChatTitle(path)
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
        'sticky top-0 z-20 hidden h-16 items-center border-b bg-paper transition-colors duration-(--duration) ease-(--ease) md:flex',
        scrolled ? 'border-line' : 'border-transparent',
      )}
    >
      {chatTitle && <p className="min-w-0 truncate px-8 text-sm text-ink">{chatTitle}</p>}
      <div ref={setSlot} className="flex min-w-0 flex-1 items-center" />
    </div>
  )
}
