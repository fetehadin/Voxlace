import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider, type RouteObject } from 'react-router'
import { appPages } from './appRoutes'
import { AuthGate } from './components/AuthGate'
import { AppError, RouteError, Splash } from './components/Splash'
// Self-hosted fonts (no third-party requests from user pages). Inter for all text, JetBrains
// Mono for code, Noto Sans Ethiopic so Amharic renders (Inter has no Ethiopic letters),
// Newsreader for the public pages' headlines only.
import '@fontsource/inter/400.css'
import '@fontsource/inter/600.css'
import '@fontsource/jetbrains-mono/400.css'
import '@fontsource/newsreader/500.css'
import '@fontsource/noto-sans-ethiopic/400.css'
import '@fontsource/noto-sans-ethiopic/600.css'
import './index.css'
import { installAutoGrow } from './lib/autoGrow'
import { markVisit } from './lib/storage'
import { lazyPage } from './lib/lazyPage'
import { applyTheme, savedTheme } from './lib/theme'
import { PrivacyPage } from './pages/Legal/PrivacyPage'
import { TermsPage } from './pages/Legal/TermsPage'
import { LoginPage } from './pages/Login/LoginPage'

// The homepage, privacy, terms and login stay in the first file: the first three are
// prerendered and must not flash a splash over their own text, and login is the next stop.
// The app's frame and everything behind the login download when they're needed (audit P1-1).
const AppShell = lazyPage(() => import('./components/AppShell'), 'AppShell')
const HowItWorks = lazyPage(() => import('./pages/Welcome/HowItWorks'), 'HowItWorks')
const ResetPasswordPage = lazyPage(
  () => import('./pages/Login/ResetPasswordPage'),
  'ResetPasswordPage',
)

applyTheme(savedTheme())
markVisit()

const queryClient: QueryClient = new QueryClient({
  // Any save may fill a profile item (FR-53): refresh the strength ring and card after each.
  mutationCache: new MutationCache({
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['profile-strength'] }),
  }),
})

const routes: RouteObject[] = [
  { path: '/login', element: <LoginPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  // Public, no login: Google's consent screen links here (FR-37).
  { path: '/privacy', element: <PrivacyPage /> },
  { path: '/terms', element: <TermsPage /> },
  // How Voxlace works: once for a new account, again from Profile. Full screen, no sidebar,
  // behind the same login, invite and privacy steps.
  {
    path: '/welcome',
    element: (
      <AuthGate>
        <HowItWorks />
      </AuthGate>
    ),
  },
  {
    element: (
      <AuthGate>
        <AppShell />
      </AuthGate>
    ),
    children: appPages,
  },
  // A link that leads nowhere: the same calm screen as a crash, with Go home.
  { path: '*', element: <AppError missing /> },
]

// Any page that crashes shows "Voxlace can't open right now" with Try again, not a blank page.
const router = createBrowserRouter(routes.map((r) => ({ ...r, errorElement: <RouteError /> })))

installAutoGrow()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <Suspense fallback={<Splash />}>
        <RouterProvider router={router} />
      </Suspense>
    </QueryClientProvider>
  </StrictMode>,
)
