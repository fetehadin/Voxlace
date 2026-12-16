import { Suspense } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { HomePage } from './pages/Home/HomePage'
import { PrivacyPage } from './pages/Legal/PrivacyPage'
import { TermsPage } from './pages/Legal/TermsPage'

/**
 * Pages written to plain HTML at build time (scripts/prerender.mjs), so a visitor or checker
 * that doesn't run JavaScript (Google's OAuth branding check) still reads the whole text.
 * `home` is the logged-out homepage and goes to dist/index.html itself (Caddy serves it for
 * /). For a logged-out visitor React adopts it as it is (hydrateRoot in main.tsx), so it is
 * rendered the way the app renders it: renderToString keeps the markers hydration needs, and
 * the Suspense here stands for the one around the router in main.tsx. The other pages are
 * replaced by a fresh render, as before.
 */
export const pages = {
  home: {
    title: 'Voxlace',
    path: '/',
    element: <HomePage still />,
  },
  privacy: { title: 'Privacy policy · Voxlace', path: '/privacy', element: <PrivacyPage /> },
  terms: { title: 'Terms of use · Voxlace', path: '/terms', element: <TermsPage /> },
}

export function render(name: keyof typeof pages): string {
  return renderToString(
    <Suspense>
      <MemoryRouter initialEntries={[pages[name].path]}>{pages[name].element}</MemoryRouter>
    </Suspense>,
  )
}
