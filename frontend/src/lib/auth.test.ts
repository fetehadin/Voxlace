import { afterEach, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

/** The login client as the app makes it, with these public settings. */
async function client(url: string) {
  vi.stubEnv('VITE_SUPABASE_URL', url)
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test')
  const { supabase } = await import('./auth')
  // Internal settings of the Supabase client: read here only to pin them.
  return supabase!.auth as unknown as {
    storageKey: string
    url: string
    flowType: string
    headers: Record<string, string>
  }
}

test('a saved login keeps the name supabase-js gave it, so nobody is logged out', async () => {
  const auth = await client('https://voxlace.com')
  // createClient's name for it: sb-<first part of the host>-auth-token.
  expect(auth.storageKey).toBe('sb-voxlace-auth-token')
  expect(auth.url).toBe('https://voxlace.com/auth/v1') // the edge Worker forwards it to Supabase
  expect(auth.flowType).toBe('implicit')
  expect(auth.headers.apikey).toBe('sb_publishable_test')
})

test('the same rule for a plain Supabase address', async () => {
  const auth = await client('https://abcdefgh.supabase.co/')
  expect(auth.storageKey).toBe('sb-abcdefgh-auth-token')
  expect(auth.url).toBe('https://abcdefgh.supabase.co/auth/v1')
})

test('no settings (local development): no login at all', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', '')
  const { supabase } = await import('./auth')
  expect(supabase).toBeNull()
})
