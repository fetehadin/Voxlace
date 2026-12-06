import { useRef, useState, type ReactNode } from 'react'
import { ErrorNote } from './ErrorNote'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { useZone } from '../api/me'
import type { ThreadRow } from '../api/types'
import {
  useDeleteThread,
  useRetitleThread,
  useThread,
  useThreads,
  useUpdateThread,
} from '../api/threads'
import { LABEL } from '../lib/platforms'
import { formatEdited } from '../lib/time'
import { iconButtonSm } from '../lib/ui'
import { cn } from '../lib/utils'
import { ConfirmDialog } from './ConfirmDialog'
import { FadeName } from './FadeName'
import { Icon } from './Icon'
import { PlatformMark } from './PlatformMark'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from './ui/dropdown-menu'
import { Tooltip } from './ui/tooltip'

/** The sidebar shows this many recent chats; All chats has the rest (owner, 6 Dec 2026). */
export const RECENT_CHATS = 5

/**
 * The sidebar's Chats list (FR-46, FR-55; DESIGN.md §2, 6 Dec 2026): the five most recent
 * chats, pinned first, then newest first, so a chat you just started shows up at once. Each
 * row has a "⋯" with the chat's actions, like the chat's title at the top of the chat. All
 * chats and the archived ones are on the Chats page.
 */
/** `bare`: no indent under a heading (the phone's ☰ menu). */
export function ChatList({ id, bare = false }: { id?: string; bare?: boolean }) {
  const list = useThreads()
  const items = list.data?.items ?? []
  const active = items.filter((t) => !t.archived)
  const archived = items.length - active.length
  const more =
    'flex min-h-8 items-center gap-2 rounded-control px-2.5 text-xs text-muted hover:bg-sunken hover:text-ink'

  return (
    <div id={id} className={bare ? undefined : 'mt-0.5 pl-[30px]'}>
      {list.isPending ? (
        <ul aria-busy="true" aria-label="Loading chats" className="flex flex-col gap-2 px-2.5 py-2">
          {['w-4/5', 'w-3/5', 'w-1/2'].map((w) => (
            <li key={w} className={cn('h-3 rounded-full bg-sunken', w)} />
          ))}
        </ul>
      ) : active.length === 0 ? (
        <p className="px-2.5 py-1.5 text-sm text-muted">Your chats will appear here.</p>
      ) : (
        <ul>
          {active.slice(0, RECENT_CHATS).map((t) => (
            <SidebarChat key={t.id} chat={t} />
          ))}
        </ul>
      )}
      <div className="mt-0.5 flex items-center">
        <Link to="/chats" className={more}>
          All chats
        </Link>
        {archived > 0 && (
          <Link to="/chats?view=archived" className={cn(more, 'ml-auto')}>
            <Icon name="archive" className="size-3.5" />
            Archived
            <span className="tabular-nums">{archived}</span>
          </Link>
        )}
      </div>
    </div>
  )
}

/**
 * One sidebar chat (owner, 6 Dec 2026): its name, fading out if it's long, and a "⋯" with the
 * chat's actions. With a mouse the ⋯ shows on hover, on the open chat and while its menu is
 * open; on touch screens it is always there. The full name shows on hover.
 */
function SidebarChat({ chat }: { chat: ThreadRow }) {
  const update = useUpdateThread()
  const [renaming, setRenaming] = useState(false)

  if (renaming)
    return (
      <li className="py-0.5">
        <RenameField
          initial={chat.title}
          onDone={(name) => {
            setRenaming(false)
            if (name && name !== chat.title) update.mutate({ id: chat.id, title: name })
          }}
        />
      </li>
    )

  return (
    <li className="group/chat relative">
      <Tooltip content={chat.title} side="right">
        <span className="block min-w-0">
          <NavLink
            to={`/chat/${chat.id}`}
            className={({ isActive }) =>
              cn(
                'flex min-h-9 items-center gap-1.5 rounded-control py-2 pl-2.5 text-sm transition-colors duration-(--duration) ease-(--ease)',
                // Room for the ⋯ whenever it shows, so the name fades before it.
                'pr-2.5 group-focus-within/chat:pr-10 group-hover/chat:pr-10 [@media(hover:none)]:pr-10',
                isActive ? 'bg-sunken pr-10 font-semibold' : 'hover:bg-sunken',
              )
            }
          >
            {chat.pinned && (
              <Icon name="pin" className="size-3.5 flex-none text-muted" aria-label="Pinned" />
            )}
            <FadeName className="flex-1">{chat.title}</FadeName>
          </NavLink>
        </span>
      </Tooltip>
      <ChatMenu chat={chat} onRename={() => setRenaming(true)} align="end" side="bottom">
        <DropdownMenuTrigger
          aria-label={`More for ${chat.title}`}
          className={cn(
            iconButtonSm,
            'absolute top-1/2 right-0.5 -translate-y-1/2 text-ink opacity-0 focus-visible:opacity-100 group-hover/chat:opacity-100 group-has-[[aria-current=page]]/chat:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-100',
          )}
        >
          <Icon name="more" className="size-4 [stroke-width:3]" />
        </DropdownMenuTrigger>
      </ChatMenu>
    </li>
  )
}

/**
 * One row on the Chats page (FR-55): the name, the platforms written for and when it was last
 * edited, with a "⋯" menu that is always visible.
 */
export function ChatRow({ chat }: { chat: ThreadRow }) {
  const update = useUpdateThread()
  const zone = useZone()
  const [renaming, setRenaming] = useState(false)
  const edited = formatEdited(chat.updated_at, zone)

  if (renaming)
    return (
      <li className="py-2">
        <RenameField
          initial={chat.title}
          onDone={(name) => {
            setRenaming(false)
            if (name && name !== chat.title) update.mutate({ id: chat.id, title: name })
          }}
        />
      </li>
    )

  return (
    <li className="relative">
      <NavLink
        to={`/chat/${chat.id}`}
        className="flex min-h-14 items-center gap-3 rounded-control px-3 py-2.5 pr-12 text-sm transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken"
      >
        {chat.pinned && !chat.archived && (
          <Icon name="pin" className="size-3.5 flex-none text-muted" aria-label="Pinned" />
        )}
        <span className="min-w-0 flex-1">
          <FadeName className="block text-md">{chat.title}</FadeName>
          <span className="mt-0.5 flex items-center gap-2 text-xs font-normal text-muted">
            {chat.platforms.map((p) => (
              <PlatformMark key={p} platform={p} className="size-3.5" />
            ))}
            <span className="sr-only">{chat.platforms.map((p) => LABEL[p]).join(', ')}</span>
            {edited && <span>Edited {edited}</span>}
          </span>
        </span>
      </NavLink>
      <ChatMenu chat={chat} onRename={() => setRenaming(true)} align="end" side="bottom">
        <DropdownMenuTrigger
          aria-label={`More for ${chat.title}`}
          // Ink, not muted: the dots must be easy to see (owner, 6 Dec 2026).
          className={cn(iconButtonSm, 'absolute top-1/2 right-2 -translate-y-1/2 text-ink')}
        >
          <Icon name="more" className="size-4 [stroke-width:3]" />
        </DropdownMenuTrigger>
      </ChatMenu>
    </li>
  )
}

/**
 * A chat's title at the top of the chat (FR-55; DESIGN.md §2, 6 Dec 2026): tap it for Rename,
 * Regenerate title, Pin, Archive and Delete, like Claude's and ChatGPT's. Rename edits the
 * title in place.
 */
export function ChatTitleMenu({ chatId, className }: { chatId: string; className?: string }) {
  const thread = useThread(chatId)
  const row = useThreads().data?.items.find((t) => t.id === chatId)
  const update = useUpdateThread()
  const retitle = useRetitleThread()
  const [renaming, setRenaming] = useState(false)
  // The list holds pin and archive; the chat itself is enough for its name.
  const chat: ThreadRow | null = row ?? (thread.data ? fromThread(thread.data) : null)
  if (!chat) return null
  const title = retitle.isPending ? 'Naming…' : chat.title

  if (renaming)
    return (
      <div className={cn('w-full max-w-md min-w-0', className)}>
        <RenameField
          initial={chat.title}
          onDone={(name) => {
            setRenaming(false)
            if (name && name !== chat.title) update.mutate({ id: chat.id, title: name })
          }}
        />
      </div>
    )

  return (
    <ChatMenu chat={chat} onRename={() => setRenaming(true)} align="start" side="bottom">
      <DropdownMenuTrigger
        aria-label={`${chat.title}: chat options`}
        className={cn(
          'flex min-h-9 max-w-full min-w-0 items-center gap-1 rounded-control px-2 text-sm font-semibold text-ink transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken data-[state=open]:bg-sunken',
          className,
        )}
      >
        {chat.pinned && !chat.archived && (
          <Icon name="pin" className="size-3.5 flex-none text-muted" aria-label="Pinned" />
        )}
        <FadeName>{title}</FadeName>
        <Icon name="chevron-down" className="size-4 flex-none" />
      </DropdownMenuTrigger>
    </ChatMenu>
  )
}

function fromThread(t: { id: string; title: string; updated_at: string }): ThreadRow {
  return {
    id: t.id,
    title: t.title,
    updated_at: t.updated_at,
    platforms: [],
    pinned: false,
    archived: false,
  }
}

/** The chat actions, shared by the sidebar's and Chats page's "⋯" and the chat's title. */
function ChatMenu({
  chat,
  onRename,
  align,
  side,
  children,
}: {
  chat: ThreadRow
  onRename: () => void
  align: 'start' | 'end'
  side: 'bottom' | 'right'
  children: ReactNode
}) {
  const update = useUpdateThread()
  const retitle = useRetitleThread()
  const remove = useDeleteThread()
  const navigate = useNavigate()
  const here = useLocation().pathname === `/chat/${chat.id}`
  const [confirming, setConfirming] = useState(false)
  const error = update.error ?? retitle.error

  return (
    <>
      <DropdownMenu>
        {children}
        <DropdownMenuContent align={align} side={side} className="min-w-48">
          <DropdownMenuItem onSelect={onRename}>
            <Icon name="pencil" className="size-4" />
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem disabled={retitle.isPending} onSelect={() => retitle.mutate(chat.id)}>
            <Icon name="sparkle" className="size-4" />
            Regenerate title
          </DropdownMenuItem>
          {!chat.archived && (
            <DropdownMenuItem onSelect={() => update.mutate({ id: chat.id, pinned: !chat.pinned })}>
              <Icon name="pin" className="size-4" />
              {chat.pinned ? 'Unpin' : 'Pin'}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem
            onSelect={() => update.mutate({ id: chat.id, archived: !chat.archived })}
          >
            <Icon name="archive" className="size-4" />
            {chat.archived ? 'Unarchive' : 'Archive'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirming(true)}>
            <Icon name="trash" className="size-4" />
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title="Delete this chat?"
        description={`“${chat.title}” and its unapproved drafts are deleted. Approved and scheduled drafts stay in Drafts and the Calendar.`}
        confirm="Delete chat"
        keep="Keep it"
        busy={remove.isPending}
        error={remove.error?.message}
        onConfirm={() =>
          remove.mutate(chat.id, {
            onSuccess: () => {
              setConfirming(false)
              if (here) navigate('/')
            },
          })
        }
      />
      {error && <ErrorNote className="px-2.5 pb-1 text-xs">{error.message}</ErrorNote>}
    </>
  )
}

/** Rename in place: Enter or leaving the field saves, Escape keeps the old name. */
function RenameField({ initial, onDone }: { initial: string; onDone: (title: string) => void }) {
  const [value, setValue] = useState(initial)
  const done = useRef(false) // Escape closes the field; the blur that may follow must not save
  const finish = (title: string) => {
    if (done.current) return
    done.current = true
    onDone(title)
  }
  return (
    <input
      aria-label="Chat name"
      autoFocus
      value={value}
      maxLength={120}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(value.trim())}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') finish(initial)
      }}
      className="min-h-9 w-full rounded-control border border-ink bg-surface px-2 text-sm"
    />
  )
}
