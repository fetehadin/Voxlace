import type { ReactNode } from 'react'
import { secondary } from '../lib/ui'
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
  DialogTrigger,
} from './ui/dialog'

/**
 * Ask before something that can't be undone (DESIGN.md §8: say what happens). The trigger
 * names the action; the dialog repeats it on a danger button, with a plain way out.
 */
export function ConfirmDialog({
  trigger,
  triggerClassName,
  title,
  description,
  confirm,
  keep = 'Keep it',
  busy = false,
  error,
  onConfirm,
  open,
  onOpenChange,
}: {
  /** Left out when the dialog is opened from elsewhere, e.g. a menu item (then pass `open`). */
  trigger?: ReactNode
  triggerClassName?: string
  title: string
  description: string
  confirm: string
  keep?: string
  busy?: boolean
  error?: string
  onConfirm: () => void
  open?: boolean
  onOpenChange?: (open: boolean) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {trigger && (
        <DialogTrigger className={triggerClassName ?? secondary}>{trigger}</DialogTrigger>
      )}
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
        {error && (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose className={secondary}>{keep}</DialogClose>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="inline-flex min-h-9 items-center rounded-control bg-danger px-3 text-sm font-semibold text-on-primary disabled:opacity-50"
          >
            {confirm}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
