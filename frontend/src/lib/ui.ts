/**
 * The component recipes (DESIGN.md §6): one place for how buttons, chips and fields look, so
 * a screen never invents its own. Built only from the tokens in index.css. On touch screens
 * every control grows to 44px (index.css), so these sizes are for mouse and keyboard.
 */

/** The one primary action on a screen: a filled pill. */
export const primary =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-sm font-semibold text-on-primary transition-[opacity,scale] duration-(--duration) ease-(--ease) hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.97] disabled:active:scale-100'

/** Secondary actions: an outlined pill. */
export const secondary =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-edge px-4 text-sm transition-[color,background-color,border-color,scale] duration-(--duration) ease-(--ease) hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.97] disabled:active:scale-100'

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
  'flex min-h-10 w-full min-w-0 items-center gap-3 rounded-control px-2.5 text-sm text-ink transition-colors duration-(--duration) ease-(--ease) hover:bg-sunken'

/** The current page's row: a tint and semibold text, so it never rests on colour alone. */
export const navItemOn = 'bg-sunken font-semibold hover:bg-sunken'

/** A choice chip (platforms, quick changes, starters). Pair with aria-pressed when it toggles. */
export const chip =
  'inline-flex min-h-9 items-center gap-1.5 rounded-full border border-line px-3 text-sm transition-[color,background-color,border-color,scale] duration-(--duration) ease-(--ease) hover:bg-sunken disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.97] disabled:active:scale-100'

/** A chip that is switched on. */
export const chipOn = 'border-primary bg-primary text-on-primary hover:bg-primary'

/** Text inputs and selects. */
export const field =
  'block min-h-10 w-full rounded-control border border-edge bg-surface px-3 text-sm placeholder:text-muted'

/** A bordered panel (one level only: never a panel inside a panel). */
export const panel = 'rounded-panel border border-line bg-surface'

/**
 * Send actions (Send now, Post to Telegram now, Retry): light green, the one colour that
 * means "this goes out" (DESIGN.md §5, 30 Nov 2026). The faint border shows its edge on white.
 */
export const send =
  'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-success/25 bg-success-soft px-4 text-sm font-semibold text-success transition-[color,background-color,border-color,scale] duration-(--duration) ease-(--ease) hover:bg-success-soft-hover disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.97] disabled:active:scale-100'

/** A status that went well (Approved, Posted): a soft green pill; pair it with a check icon. */
export const successPill =
  'inline-flex flex-none items-center gap-1 rounded-full bg-success-soft px-2 py-0.5 text-xs text-success'

/** An error box: soft red, red text; pair it with role="alert" and the alert icon. */
export const alert =
  'flex items-start gap-2 rounded-control bg-danger-soft px-3 py-2 text-sm text-danger'

/** A one-line confirmation ("Copied.", "Saved."): green text; pair it with a check icon. */
export const confirmText = 'inline-flex items-center gap-1 text-success'
