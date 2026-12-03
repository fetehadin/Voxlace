import { useState } from 'react'
import { cn } from '../../lib/utils'
import { Chip } from './Chip'
import { input } from './fields'

/** The chips everyone sees; anything else is typed under "Other". Ids match docs/API.md. */
export const AUDIENCE_CHIPS: Array<[string, string]> = [
  ['developers', 'Developers'],
  ['designers', 'Designers'],
  ['founders', 'Founders'],
  ['marketers', 'Marketers'],
  ['students', 'Students'],
  ['teachers', 'Teachers'],
  ['health_workers', 'Health workers'],
]
const MAX = 10 // docs/API.md: up to 10 answers
const known = new Set(AUDIENCE_CHIPS.map(([id]) => id))

/**
 * Who reads you (FR-16, FR-33), asked once for every platform: tap any chips, or type your
 * own words under Other. It shapes the best hours; picking none means everyone.
 */
export function AudienceChips({
  id,
  value,
  onChange,
}: {
  id?: string
  value: string[]
  onChange: (next: string[]) => void
}) {
  const [other, setOther] = useState('')
  const own = value.filter((a) => !known.has(a))
  const toggle = (a: string) =>
    onChange(value.includes(a) ? value.filter((x) => x !== a) : [...value, a])
  const add = () => {
    const word = other.trim()
    if (!word) return
    if (!value.some((a) => a.toLowerCase() === word.toLowerCase()) && value.length < MAX)
      onChange([...value, word])
    setOther('')
  }

  return (
    <div id={id} className="scroll-mt-6">
      <div role="group" aria-label="Who reads you" className="mt-2 flex flex-wrap gap-2">
        {AUDIENCE_CHIPS.map(([a, label]) => (
          <Chip key={a} on={value.includes(a)} onClick={() => toggle(a)}>
            {label}
          </Chip>
        ))}
        {own.map((a) => (
          <Chip key={a} on onClick={() => toggle(a)} aria-label={`Remove ${a}`}>
            {a} <span aria-hidden="true">×</span>
          </Chip>
        ))}
      </div>
      {value.length < MAX && (
        <div className="mt-3 flex max-w-sm gap-2">
          <label className="sr-only" htmlFor={id ? `${id}-other` : undefined}>
            Other readers
          </label>
          <input
            id={id ? `${id}-other` : undefined}
            className={cn(input, 'mt-0')}
            value={other}
            maxLength={40}
            placeholder="Other… e.g. nurses"
            onChange={(e) => setOther(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
          />
          <button
            type="button"
            className="min-h-10 flex-none rounded-full border border-edge px-4 text-sm disabled:opacity-50"
            disabled={!other.trim()}
            onClick={add}
          >
            Add
          </button>
        </div>
      )}
    </div>
  )
}
