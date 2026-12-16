// Runs before the app, straight after #root (index.html loads it there, without defer).
// It lives in its own file, not inline in index.html, so the Content-Security-Policy can
// allow scripts only from our own origin (deploy/Caddyfile: script-src 'self').
// The build writes the logged-out homepage into #root (scripts/prerender.mjs) for
// visitors without JavaScript. Every other route gets this same file, and a logged-in
// visitor gets the app at /: swap it for the opening mark there before it paints.
;(function () {
  // Only the public pages belong in search results; app screens and log-in don't
  // (owner, 11 Dec 2026: Google showed the log-in page first). Each public page names
  // its own address as the canonical one.
  var path = location.pathname.replace(/\/+$/, '') || '/'
  var head = document.head
  if (['/', '/try', '/privacy', '/terms'].indexOf(path) === -1) {
    var robots = document.createElement('meta')
    robots.name = 'robots'
    robots.content = 'noindex'
    head.appendChild(robots)
    // Not indexed, so it names no canonical address either: the home page's one would
    // tell search engines this page is the home page (audit P3-7).
    var homeCanonical = head.querySelector('link[rel="canonical"]')
    if (homeCanonical) homeCanonical.remove()
  } else {
    var canonical = head.querySelector('link[rel="canonical"]')
    if (canonical) canonical.href = 'https://voxlace.com' + (path === '/' ? '/' : path)
  }
  var root = document.getElementById('root')
  if (!root.querySelector('[data-prerendered="home"]')) return
  var loggedIn = false
  try {
    for (var i = 0; i < localStorage.length; i++)
      if (/^sb-.+-auth-token$/.test(localStorage.key(i) || '')) loggedIn = true
  } catch (e) {}
  // A logged-out visitor at / keeps it, and the app adopts it as it is (main.tsx): play the
  // hero's one moving moment on it from the first paint (index.css, .home-moves).
  if (location.pathname === '/' && !loggedIn) {
    document.documentElement.classList.add('home-moves')
    return
  }
  // Anyone else: the same centred mark as components/Splash.tsx until the app replaces it.
  root.innerHTML =
    '<div role="status" style="position:fixed;inset:0;display:grid;place-items:center;background:var(--paper);color:var(--ink)">' +
    '<svg data-boot viewBox="0 0 531.5 508" width="48" height="48" aria-label="Opening Voxlace" style="animation:breathe 1.8s ease-in-out infinite">' +
    '<path fill="currentColor" d="M266 508Q342 508 402 474.5Q462 441 496.8 383Q531.5 325 531.5 253Q531.5 181 496.5 123.8Q461.5 66.5 401.5 33.2Q341.5 0 265.5 0Q190 0 129.8 33.5Q69.5 67 34.8 124Q0 181 0 253Q0 253.5 0 254H0V497.4C0 503.2 4.8 508 10.6 508L265.8 508Q265.9 508 266 508ZM265.5 369Q233.5 369 208.5 354.5Q183.5 340 169.5 313.8Q155.5 287.5 155.5 254Q155.5 220 169.5 194.2Q183.5 168.5 208.5 153.8Q233.5 139 265.5 139Q298.5 139 323 153.5Q347.5 168 361.8 193.8Q376 219.5 376 253.5Q376 287.5 362.2 313.8Q348.5 340 323.5 354.5Q298.5 369 265.5 369Z"/></svg></div>'
})()
