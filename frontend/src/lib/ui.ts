/**
 * The component recipes (DESIGN.md §6): one place for how buttons, chips and fields look, so
 * a screen never invents its own. Built only from the tokens in index.css. On touch screens
 * every control grows to 44px (index.css), so these sizes are for mouse and keyboard.
 */

/** The one primary action on a screen: a filled pill. */
export const primary =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity duration-(--duration) ease-(--ease) hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40'

/** Secondary actions: an outlined pill. */
export const secondary =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-edge px-4 text-sm transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50'

/** Low emphasis: text only, a tint on hover. */
export const ghost =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full px-3 text-sm text-muted transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken hover:text-ink disabled:cursor-not-allowed disabled:opacity-50'

/** A square icon button; always give it an aria-label (and a Tooltip). */
export const iconButton =
  'grid size-10 flex-none place-items-center rounded-full text-muted transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken hover:text-ink disabled:cursor-not-allowed disabled:opacity-40'

/** The smaller icon button for dense places: the sidebar header, list rows, section headings. */
export const iconButtonSm =
  'grid size-8 flex-none place-items-center rounded-control text-muted transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken hover:text-ink disabled:cursor-not-allowed disabled:opacity-40'

/** A sidebar row (nav items and chats): full width, icon then label. */
export const navItem =
  'flex min-h-9 w-full min-w-0 items-center gap-3 rounded-control px-2.5 text-sm text-ink transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken'

/** The current page's row: a tint, and the accent mark at its left edge (selection = accent). */
export const navItemOn =
  'bg-sunken font-semibold before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-accent'

/** A choice chip (platforms, quick changes, starters). Pair with aria-pressed when it toggles. */
export const chip =
  'inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3 text-sm transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50'

/** A chip that is switched on: the accent's soft tint (selection is the accent's job, §5). */
export const chipOn = 'border-accent bg-accent-soft text-ink hover:bg-accent-soft'

/** Text inputs and selects. */
export const field =
  'block min-h-10 w-full rounded-control border border-edge bg-surface px-3 text-sm placeholder:text-muted'

/** A bordered panel (one level only: never a panel inside a panel). */
export const panel = 'rounded-panel border border-line bg-surface'
