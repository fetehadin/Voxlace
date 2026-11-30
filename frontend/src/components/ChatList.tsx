import { useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router'
import { useZone } from '../api/me'
import type { ThreadRow } from '../api/types'
import { useDeleteThread, useRetitleThread, useThreads, useUpdateThread } from '../api/threads'
import { LABEL } from '../lib/platforms'
import { formatEdited } from '../lib/time'
import { iconButtonSm } from '../lib/ui'
import { cn } from '../lib/utils'
import { ConfirmDialog } from './ConfirmDialog'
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

/**
 * The sidebar's recent conversations (FR-46, FR-55; DESIGN.md §2): pinned first, then newest
 * first, filling the sidebar's free height and scrolling on its own. Each row has a "⋯" menu
 * (Rename, Regenerate title, Pin, Archive, Delete). Archived chats live on the Chats page;
 * a link at the end goes there.
 */
export function ChatList() {
  const list = useThreads()
  const items = list.data?.items ?? []
  const active = items.filter((t) => !t.archived)
  const archived = items.length - active.length

  return (
    <section aria-labelledby="recent-title" className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-1 pt-1 pr-1 pb-1 pl-2.5">
        <h2 id="recent-title" className="flex-1 text-xs font-semibold text-muted">
          Recent
        </h2>
        <Tooltip content="Refresh chats">
          <button
            type="button"
            aria-label="Refresh chats"
            onClick={() => void list.refetch()}
            className={cn(iconButtonSm, 'size-7', list.isFetching && 'animate-spin')}
          >
            <Icon name="refresh" className="size-4" />
          </button>
        </Tooltip>
      </div>
      {list.isPending ? (
        <ul aria-busy="true" aria-label="Loading chats" className="flex flex-col gap-2 px-2.5 py-2">
          {['w-4/5', 'w-3/5', 'w-1/2'].map((w) => (
            <li key={w} className={cn('h-3 rounded-full bg-sunken', w)} />
          ))}
        </ul>
      ) : active.length === 0 ? (
        <p className="px-2.5 py-1 text-sm text-muted">Your chats will appear here.</p>
      ) : (
        <div className="-mr-1 min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1">
          <ul>
            {active.map((t) => (
              <ChatRow key={t.id} chat={t} />
            ))}
          </ul>
          {archived > 0 && (
            <Link
              to="/chats?view=archived"
              className="mt-1 flex min-h-9 items-center gap-2 rounded-control px-2.5 text-sm text-muted hover:bg-sunken hover:text-ink"
            >
              <Icon name="archive" className="size-4" />
              Archived
              <span className="ml-auto tabular-nums">{archived}</span>
            </Link>
          )}
        </div>
      )}
    </section>
  )
}

/**
 * One chat: a link with a "⋯" menu (FR-55). `page` is the Chats page's taller row, with the
 * platforms written for and when it was last edited; the menu is always visible there.
 */
export function ChatRow({ chat, page = false }: { chat: ThreadRow; page?: boolean }) {
  const update = useUpdateThread()
  const retitle = useRetitleThread()
  const remove = useDeleteThread()
  const navigate = useNavigate()
  const zone = useZone()
  const here = useLocation().pathname === `/chat/${chat.id}`
  const [renaming, setRenaming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const error = update.error ?? retitle.error
  const title = retitle.isPending ? 'Naming…' : chat.title
  const edited = formatEdited(chat.updated_at, zone)

  if (renaming)
    return (
      <li className={page ? 'py-2' : 'px-1'}>
        <RenameField
          initial={chat.title}
          onDone={(name) => {
            setRenaming(false)
            if (name && name !== chat.title) update.mutate({ id: chat.id, title: name })
          }}
        />
      </li>
    )

  const link = (
    <NavLink
      to={`/chat/${chat.id}`}
      className={({ isActive }) =>
        cn(
          'flex items-center gap-1.5 rounded-control text-sm transition-colors duration-(--duration) ease-(--ease)',
          page ? 'min-h-14 gap-3 px-3 py-2.5 pr-12' : 'min-h-9 py-2 pr-9 pl-2.5',
          isActive ? 'bg-sunken font-semibold' : 'hover:bg-sunken',
        )
      }
    >
      {chat.pinned && !chat.archived && (
        <Icon name="pin" className="size-3.5 flex-none text-muted" aria-label="Pinned" />
      )}
      {page ? (
        <span className="min-w-0 flex-1">
          <span className="block truncate text-md">{title}</span>
          <span className="mt-0.5 flex items-center gap-2 text-xs font-normal text-muted">
            {chat.platforms.map((p) => (
              <PlatformMark key={p} platform={p} className="size-3.5" />
            ))}
            <span className="sr-only">{chat.platforms.map((p) => LABEL[p]).join(', ')}</span>
            {edited && <span>Edited {edited}</span>}
          </span>
        </span>
      ) : (
        <span className="truncate">{title}</span>
      )}
    </NavLink>
  )

  return (
    <li className="group relative">
      {page ? (
        link
      ) : (
        <Tooltip content={chat.title} side="right">
          <span className="block">{link}</span>
        </Tooltip>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`More for ${chat.title}`}
          className={cn(
            iconButtonSm,
            'absolute data-[state=open]:opacity-100',
            page
              ? 'top-1/2 right-2 -translate-y-1/2'
              : 'top-0.5 right-0.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 focus-visible:opacity-100',
          )}
        >
          <Icon name="more" className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align={page ? 'end' : 'start'}
          side={page ? 'bottom' : 'right'}
          className="min-w-48"
        >
          <DropdownMenuItem onSelect={() => setRenaming(true)}>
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
      {error && (
        <p role="alert" className="px-2.5 pb-1 text-xs text-danger">
          {error.message}
        </p>
      )}
    </li>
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
