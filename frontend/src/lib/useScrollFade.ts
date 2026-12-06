import { useCallback, useRef } from 'react'

/**
 * A row that scrolls sideways shows a soft fade at an edge while there is more that way
 * (DESIGN.md §5, owner, 6 Dec 2026), so cut-off tabs and chips never look like the end. Use
 * the ref on an element with the `scroll-row` class; it sets data-more="start end".
 */
export function useScrollFade<T extends HTMLElement>() {
  const stop = useRef<() => void>(() => {})
  return useCallback((el: T | null) => {
    stop.current()
    if (!el) return
    const update = () => {
      const more = []
      if (el.scrollLeft > 2) more.push('start')
      if (el.scrollLeft + el.clientWidth < el.scrollWidth - 2) more.push('end')
      el.dataset.more = more.join(' ')
    }
    update()
    el.addEventListener('scroll', update, { passive: true })
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    watch?.observe(el)
    stop.current = () => {
      el.removeEventListener('scroll', update)
      watch?.disconnect()
    }
  }, [])
}
