import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router'
import { HomePage } from './pages/Home/HomePage'
import { PrivacyPage } from './pages/Legal/PrivacyPage'
import { TermsPage } from './pages/Legal/TermsPage'

/**
 * Pages written to plain HTML at build time (scripts/prerender.mjs), so a visitor or checker
 * that doesn't run JavaScript (Google's OAuth branding check) still reads the whole text.
 * The browser then starts the app as usual and React replaces this markup (the homepage with
 * its moving version). `home` is the
 * logged-out homepage and goes to dist/index.html itself (Caddy serves it for /).
 */
export const pages = {
  home: {
    title: 'Voxlace: posts for X, LinkedIn and Telegram in your own voice',
    path: '/',
    element: <HomePage still />,
  },
  privacy: { title: 'Privacy policy · Voxlace', path: '/privacy', element: <PrivacyPage /> },
  terms: { title: 'Terms of use · Voxlace', path: '/terms', element: <TermsPage /> },
}

export function render(name: keyof typeof pages): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[pages[name].path]}>{pages[name].element}</MemoryRouter>,
  )
}
