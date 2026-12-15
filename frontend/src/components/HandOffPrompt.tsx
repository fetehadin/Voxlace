import type { HandOff } from '../lib/useHandOff'
import { ErrorNote } from './ErrorNote'
import { Confirmed } from './StatusPill'
import { Button } from './ui/button'
import { cn } from '../lib/utils'

/**
 * After a hand-off (DESIGN.md §4.2): what happened, then "Did you post it?" → Posted.
 * Voxlace can't see the platform, so only the user's yes marks it Posted (GLOSSARY: Posted).
 */
export function HandOffPrompt({ hand, className }: { hand: HandOff; className?: string }) {
  return (
    <div aria-live="polite" className={cn('flex flex-col gap-2 text-sm', className)}>
      {hand.note && (
        <p>
          <Confirmed>{hand.note}</Confirmed>
        </p>
      )}
      {hand.failed && <ErrorNote>{hand.failed}</ErrorNote>}
      <p className="font-semibold">Did you post it?</p>
      <div className="flex gap-2">
        <Button variant="success" disabled={hand.marking} onClick={hand.markPosted}>
          Yes, mark as posted
        </Button>
        <Button onClick={hand.notYet}>Not yet</Button>
      </div>
      {hand.error && <ErrorNote>{hand.error.message}</ErrorNote>}
    </div>
  )
}
