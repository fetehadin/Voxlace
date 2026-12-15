import { expect, test } from 'vitest'
import html from '../index.html?raw'

// The Content-Security-Policy in deploy/Caddyfile* allows scripts only from our own origin
// (and Google's sign-in script). An inline <script> in index.html would be blocked in
// production and break the page, so code that must run before the app goes in public/boot.js.
// backend/tests/test_deploy_headers.py checks the policy itself.

test('index.html runs no inline script, so the CSP needs no unsafe-inline for scripts', () => {
  const scripts = [...html.matchAll(/<script\b([^>]*)>/g)].map((m) => m[1])
  expect(scripts.length).toBeGreaterThan(0)
  for (const attrs of scripts) {
    const data = /type="application\/ld\+json"/.test(attrs) // data, never run
    expect(data || /\bsrc="/.test(attrs), `inline <script${attrs}>`).toBe(true)
  }
  expect(html).not.toMatch(/\son[a-z]+="/) // no onclick="..." handlers either
})
