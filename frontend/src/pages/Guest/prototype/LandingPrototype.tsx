// PROTOTYPE (throwaway, dev only): three homepage directions on `/`, picked with ?variant=A|B|C
// and the floating bar at the bottom (← → keys too). Never shipped: AuthGate mounts it only in
// dev builds. Fold the winner into the real homepage, then delete this folder.
import { useEffect } from 'react'
import { useSearchParams } from 'react-router'
import { MOTION_CSS } from './parts'
import { nameA, VariantA } from './VariantA'
import { nameB, VariantB } from './VariantB'
import { nameC, VariantC } from './VariantC'

const VARIANTS = { A: [nameA, VariantA], B: [nameB, VariantB], C: [nameC, VariantC] } as const
type Key = keyof typeof VARIANTS
const KEYS = Object.keys(VARIANTS) as Key[]

export function LandingPrototype() {
  const [params, setParams] = useSearchParams()
  const key = (KEYS.includes(params.get('variant') as Key) ? params.get('variant') : 'A') as Key
  const [name, Variant] = VARIANTS[key]
  const go = (step: number) =>
    setParams(
      { variant: KEYS[(KEYS.indexOf(key) + step + KEYS.length) % KEYS.length] },
      {
        replace: true,
      },
    )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.closest('input, textarea, [contenteditable]')) return
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (
    <>
      <style>{MOTION_CSS}</style>
      <Variant key={key} />
      <div className="fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full bg-[#111] p-1 text-sm text-white shadow-2xl ring-2 ring-[#ff3d8b]">
        <button
          type="button"
          onClick={() => go(-1)}
          className="rounded-full px-3 py-1.5 hover:bg-white/15"
        >
          ←
        </button>
        <span className="px-2 font-semibold">
          {key} · {name}
        </span>
        <button
          type="button"
          onClick={() => go(1)}
          className="rounded-full px-3 py-1.5 hover:bg-white/15"
        >
          →
        </button>
      </div>
    </>
  )
}
