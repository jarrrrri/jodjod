// Keeps the app usable offline: pages are network-first, everything else
// (hashed assets and fonts) is cache-first. Supabase requests are never cached.
const CACHE = 'jodjai-v1'
importScripts('./sw-prune.js')

const MANIFEST = './__sw-assets'

// After a fresh index.html arrives, drop cached assets of older builds.
async function prune(res) {
  try {
    const html = await res.text()
    const cache = await caches.open(CACHE)
    const prevRes = await cache.match(MANIFEST)
    const prev = prevRes ? await prevRes.json() : null
    const keys = await cache.keys()
    const { refs, del } = planPrune(
      keys.map((k) => k.url),
      html,
      prev,
    )
    await Promise.all(del.map((u) => cache.delete(u)))
    await cache.put(MANIFEST, new Response(JSON.stringify(refs)))
  } catch {
    // pruning is best-effort; never break the app
  }
}

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  const cacheable =
    url.origin === self.location.origin ||
    ['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname)
  if (!cacheable) return

  if (request.mode === 'navigate') {
    // Login redirects carry one-time codes in the URL; don't store those.
    if (url.search) return
    event.respondWith(
      fetch(request)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put(request, copy))
          if (res.ok) event.waitUntil(prune(res.clone()))
          return res
        })
        .catch(() => caches.match(request).then((r) => r ?? caches.match('./'))),
    )
    return
  }

  event.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ??
        fetch(request).then((res) => {
          if (res.ok || res.type === 'opaque') {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(request, copy))
          }
          return res
        }),
    ),
  )
})
