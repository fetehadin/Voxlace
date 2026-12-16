/**
 * What the app can know about this visit before Supabase answers, so a logged-out visitor's
 * homepage shows at once instead of after the login check (NFR-1, Lighthouse mobile LCP).
 */

/**
 * Whether this browser may be logged in: a saved login (the name public/boot.js looks for)
 * or a login link's token in the address. False means logged out for sure. If storage can't
 * be read, it says "maybe" and the app waits for Supabase as before.
 */
export function mayBeLoggedIn(): boolean {
  try {
    for (let i = 0; i < localStorage.length; i++)
      if (/^sb-.+-auth-token$/.test(localStorage.key(i) ?? '')) return true
  } catch {
    return true
  }
  return /[#&](access_token|error_description)=/.test(location.hash)
}

/**
 * The homepage arrived already written into the page (scripts/prerender.mjs) and boot.js
 * kept it, which it does only for a logged-out visitor at /. Read once, before React starts.
 * Then React adopts that HTML as it is (hydrateRoot in main.tsx) rather than drawing it again,
 * and the hero stays the finished scene: the visitor is already looking at it.
 */
export const servedHome: boolean =
  typeof document !== 'undefined' &&
  document.querySelector('#root [data-prerendered="home"]') !== null
