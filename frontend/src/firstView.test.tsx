import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, StrictMode, Suspense } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, vi } from 'vitest'

vi.mock('./lib/auth', () => ({
  supabase: {
    auth: {
      getSession: async () => ({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  },
  accessToken: async () => null,
}))

afterEach(() => {
  document.body.innerHTML = ''
  localStorage.clear()
  location.hash = ''
})

test('a logged-out visitor keeps the prerendered homepage: React adopts it, no redraw', async () => {
  // The build's HTML, then the app's own tree around AuthGate, as in main.tsx.
  const { render } = await import('./prerender')
  const root = document.createElement('div')
  root.id = 'root'
  root.innerHTML = render('home')
  document.body.append(root)
  const intro = root.querySelector('main p')! // the phone's largest text (Lighthouse LCP)

  const { AuthGate } = await import('./components/AuthGate')
  const { Splash } = await import('./components/Splash')
  const { mayBeLoggedIn, servedHome } = await import('./lib/firstView')
  expect(servedHome).toBe(true)
  expect(mayBeLoggedIn()).toBe(false)

  const router = createMemoryRouter([{ path: '/', element: <AuthGate>app</AuthGate> }])
  const mismatches: unknown[] = []
  await act(async () => {
    hydrateRoot(
      root,
      <StrictMode>
        <QueryClientProvider client={new QueryClient()}>
          <Suspense fallback={<Splash />}>
            <RouterProvider router={router} />
          </Suspense>
        </QueryClientProvider>
      </StrictMode>,
      { onRecoverableError: (e) => mismatches.push(e) },
    )
  })
  expect(mismatches).toEqual([])
  expect(root.querySelector('main p')).toBe(intro) // the same node, never painted twice
  expect(root.querySelector('[data-prerendered="home"]')).not.toHaveClass('home-live')
})

test('a saved login or a login link in the address may mean logged in', async () => {
  const { mayBeLoggedIn } = await import('./lib/firstView')
  expect(mayBeLoggedIn()).toBe(false)
  localStorage.setItem('voxlace-theme', 'dark') // not a login
  expect(mayBeLoggedIn()).toBe(false)
  localStorage.setItem('sb-voxlace-auth-token', '{}')
  expect(mayBeLoggedIn()).toBe(true)
  localStorage.clear()
  location.hash = '#access_token=abc&type=signup'
  expect(mayBeLoggedIn()).toBe(true)
})
