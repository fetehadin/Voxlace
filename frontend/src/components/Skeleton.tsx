/**
 * Grey bars where content is about to appear (DESIGN.md §7, 29 Nov 2026, like Claude's
 * settings): the shape of a section instead of the word "Loading…". They pulse gently, still
 * under reduced motion; screen readers hear "Loading".
 */
export function PanelSkeleton() {
  const bar = 'rounded-full bg-sunken motion-safe:animate-pulse'
  return (
    // No status role: the section's own messages (a warning, "Saved") keep that role.
    <div aria-busy="true" className="mt-6 flex flex-col gap-4">
      <span className="sr-only">Loading</span>
      <span
        aria-hidden="true"
        className={`h-8 w-56 rounded-control bg-sunken motion-safe:animate-pulse`}
      />
      <span aria-hidden="true" className={`h-5 w-80 max-w-full ${bar}`} />
      <span aria-hidden="true" className={`mt-4 h-3 w-full ${bar}`} />
      <span aria-hidden="true" className={`h-3 w-full ${bar}`} />
      <span aria-hidden="true" className={`h-3 w-2/3 ${bar}`} />
    </div>
  )
}
