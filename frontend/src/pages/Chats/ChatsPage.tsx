import { useId, useState } from 'react'
import { ErrorNote } from '../../components/ErrorNote'
import { Link, useSearchParams } from 'react-router'
import { useThreads } from '../../api/threads'
import { ChatRow } from '../../components/ChatList'
import { Icon } from '../../components/Icon'
import { PageBar } from '../../components/TopBar'
import type { ReactNode } from 'react'
import { Button } from '../../components/ui/button'
import { field } from '../../lib/ui'
import { cn } from '../../lib/utils'

/** GET /threads returns the 50 most recently touched chats (docs/API.md "Threads"). */
const LIST_CAP = 50

/**
 * Every chat in one place (FR-46, FR-55; DESIGN.md §2): search by title, All or Archived, and
 * the same "⋯" actions as the sidebar. Search filters the loaded list in the browser: every
 * typed word must appear in the title, in any order.
 */
export function ChatsPage() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'archived' ? 'archived' : 'all'
  const [query, setQuery] = useState('')
  const list = useThreads()
  const searchId = useId()

  const items = list.data?.items ?? []
  const archivedCount = items.filter((t) => t.archived).length
  const inView = items.filter((t) => (view === 'archived' ? t.archived : !t.archived))
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = inView.filter((t) => words.every((w) => t.title.toLowerCase().includes(w)))

  return (
    <div className="mx-auto max-w-column px-4 pt-2 pb-12 md:px-6 md:pb-16">
      <PageBar className="max-w-column px-0 md:px-6">
        <h1 className="text-xl font-semibold tracking-tight">Chats</h1>
        <Button asChild variant="primary" className="ml-auto">
          <Link to="/">
            <Icon name="plus" className="size-4" />
            New chat
          </Link>
        </Button>
      </PageBar>

      <div className="relative mt-4">
        <label htmlFor={searchId} className="sr-only">
          Search chats
        </label>
        <Icon
          name="search"
          className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted"
        />
        <input
          id={searchId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search your chats"
          className={cn(field, 'min-h-11 rounded-full pl-9 text-md')}
        />
      </div>

      {/* Two filters on one list, so toggle buttons rather than tabs: tabs promise panels
          that this page doesn't have (audit P1-3). */}
      <div role="group" aria-label="Which chats" className="mt-4 flex gap-1 border-b border-line">
        <ViewButton pressed={view === 'all'} onClick={() => setParams({})}>
          All
        </ViewButton>
        <ViewButton pressed={view === 'archived'} onClick={() => setParams({ view: 'archived' })}>
          Archived
          {archivedCount > 0 && <span className="tabular-nums">{archivedCount}</span>}
        </ViewButton>
      </div>

      {list.isError && <ErrorNote className="mt-4">{list.error.message}</ErrorNote>}

      {list.isPending && (
        <ul aria-busy="true" aria-label="Loading chats" className="mt-2 flex flex-col">
          {['w-2/3', 'w-1/2', 'w-3/5'].map((w) => (
            <li key={w} className="flex min-h-14 flex-col justify-center gap-2 px-3">
              <span className={cn('block h-3 rounded-full bg-sunken', w)} />
              <span className="block h-2.5 w-24 rounded-full bg-sunken" />
            </li>
          ))}
        </ul>
      )}

      {list.data &&
        (shown.length ? (
          <ul className="mt-2 flex flex-col gap-0.5">
            {shown.map((t) => (
              <ChatRow key={t.id} chat={t} />
            ))}
          </ul>
        ) : (
          <Empty view={view} query={query} hasAny={items.length > 0} />
        ))}

      {items.length >= LIST_CAP && (
        <p className="mt-6 text-center text-xs text-muted">
          Showing your {LIST_CAP} most recent chats.
        </p>
      )}
    </div>
  )
}

/** All or Archived: looks like a line tab, the ink bar under the one that's on. */
function ViewButton({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'relative -mb-px inline-flex min-h-9 items-center gap-2 border-b-2 px-3 text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-muted',
        pressed ? 'border-ink text-ink' : 'border-transparent text-muted hover:text-ink',
      )}
    >
      {children}
    </button>
  )
}

/** One sentence and, when it helps, one action (DESIGN.md §7). */
function Empty({ view, query, hasAny }: { view: string; query: string; hasAny: boolean }) {
  const text = query.trim()
    ? `No chats match “${query.trim()}”.`
    : view === 'archived'
      ? 'No archived chats. Archive one from its ⋯ menu to tidy your list.'
      : hasAny
        ? 'Every chat is archived.'
        : 'Your chats will appear here.'
  return (
    <div className="mt-6 rounded-panel border border-dashed border-line px-6 py-8 text-center">
      <p className="text-muted">{text}</p>
      {!hasAny && (
        <Button asChild variant="primary" className="mt-4">
          <Link to="/">Start a chat</Link>
        </Button>
      )}
    </div>
  )
}
