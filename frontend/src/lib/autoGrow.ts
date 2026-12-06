/**
 * Message boxes grow with their text through CSS `field-sizing: content`. Firefox and older
 * Safari don't have it yet (owner, 6 Dec 2026: the same look in every browser), so there a box
 * with that class grows here instead, as you type or when text is put into it.
 */
const SIZED = '[field-sizing:content]'
const native = () => typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content')

export function grow(el: HTMLTextAreaElement | null) {
  if (!el || native() || !el.className.includes(SIZED)) return
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`
}

/** Once, at start: every sized box grows as you type, in browsers without field-sizing. */
export function installAutoGrow() {
  if (typeof document === 'undefined' || native()) return
  document.addEventListener('input', (e) => {
    if (e.target instanceof HTMLTextAreaElement) grow(e.target)
  })
}
