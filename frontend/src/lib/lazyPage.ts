import { lazy, type ComponentType } from 'react'

const RELOADED = 'voxlace-reloaded-for-new-version'

/**
 * A page that downloads only when it is first opened (audit P1-1, 14 Dec 2026): the signed-out
 * homepage no longer carries the whole app. `name` is the page's named export.
 *
 * After a deploy, a tab opened earlier asks for file names that no longer exist. Then the page
 * reloads once, which fetches the new version; a second failure in the same tab shows the usual
 * "can't open" screen instead of reloading forever.
 */
export function lazyPage<M extends Record<K, ComponentType<never>>, K extends keyof M>(
  load: () => Promise<M>,
  name: K,
): M[K] {
  // Typed as the page itself, so JSX checks the page's own props (DraftsPage's platform).
  const page = lazy(async () => {
    try {
      const loaded = (await load())[name]
      sessionStorage.removeItem(RELOADED)
      return { default: loaded as ComponentType<object> }
    } catch (error) {
      if (!sessionStorage.getItem(RELOADED)) {
        sessionStorage.setItem(RELOADED, '1')
        window.location.reload()
      }
      throw error
    }
  })
  return page as unknown as M[K]
}
