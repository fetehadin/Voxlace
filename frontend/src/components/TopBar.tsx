import {
  createContext,
  useContext,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router'
import { useMedia } from '../lib/useMedia'
import { cn } from '../lib/utils'
import { ChatTitleMenu } from './ChatList'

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
  const inner = (bar: boolean) => (
    <div
      className={cn(
        'mx-auto flex w-full min-w-0 flex-wrap items-center gap-x-3',
        className,
        bar && 'bar-inner',
      )}
    >
      {children}
    </div>
  )
  if (wide && slot) return createPortal(inner(true), slot)
  return <div className="pt-4">{inner(false)}</div>
}

/** The chat on screen, if any (`path`: the page behind Profile while it is open). */
export function useChatId(path?: string): string | undefined {
  const here = useLocation().pathname
  return /^\/chat\/([^/]+)/.exec(path ?? here)?.[1]
}

/**
 * The fixed 64px bar at the top of the content column on wide screens, like claude.ai's.
 * Each page puts its bold heading and controls into it with <PageBar>; a chat shows its
 * title with its menu (`path`: the page behind Profile while it is open). It never draws a line under
 * itself (owner, 30 Nov 2026): the page scrolls under it. Phones have their own header in AppShell.
 */
/** `lead`: the sidebar's fold button, first in the bar (owner, 10 Dec 2026). */
export function TopBar({ path, lead }: { path?: string; lead?: React.ReactNode }) {
  const setSlot = useContext(SlotContext)?.[1]
  const chatId = useChatId(path)
  return (
    <div
      data-testid="top-bar"
      className={cn('sticky top-0 z-20 hidden h-16 items-center bg-paper md:flex')}
    >
      {lead && <div className="relative z-10 ml-3 flex-none">{lead}</div>}
      {chatId && <ChatTitleMenu chatId={chatId} className={lead ? 'ml-2' : 'ml-6'} />}
      {/* A page's heading spans the whole bar, so it centres on the same line as the page
          below and its edges meet the content's (in the space after the fold button it sat
          ~22px right). .bar-inner keeps it clear of the button when the page is narrow. */}
      <div
        ref={setSlot}
        className={
          chatId ? 'flex min-w-0 flex-1 items-center' : 'absolute inset-0 flex min-w-0 items-center'
        }
      />
    </div>
  )
}
