// Kitakits service worker — runtime caching for offline use.
//
// Strategy:
//   - Navigations + RSC flight payloads: network-first (via navigation
//     preload when available), cached page, then /offline.html
//   - /_next/static + /icons: cache-first (content-hashed, immutable)
//   - Other same-origin GETs: stale-while-revalidate
//   - Cross-origin: only images are cached (UploadThing/CDN); everything else passes through
//
// Never cached: non-GET requests, Range requests (Bunny/HLS video breaks if
// intercepted), /admin, and /api responses (auth-sensitive REST endpoints).
// Bump VERSION to force a full cache refresh on the next activate.

const VERSION = 'v8'

// Offline page/RSC fallbacks older than this are never served: they carry
// server-action IDs from a dead build, and reviving them just makes the
// client spam "Failed to find Server Action" against the current deploy.
// /offline.html is a better experience than a broken stale app.
const PAGES_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000

// Dev hosts — `next dev` chunks under /_next aren't content-hashed, so any
// caching strategy serves stale code after every edit (stale server-action
// references surface as "module factory is not available"). Bypass the worker
// entirely; production builds still get the full caching behavior.
const DEV_HOST =
  self.location.hostname === 'localhost' ||
  self.location.hostname === '127.0.0.1' ||
  self.location.hostname.endsWith('.local') ||
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(self.location.hostname)
const STATIC_CACHE = `kitakits-static-${VERSION}`
const PAGES_CACHE = `kitakits-pages-${VERSION}`
const MEDIA_CACHE = `kitakits-media-${VERSION}`
const ALL_CACHES = [STATIC_CACHE, PAGES_CACHE, MEDIA_CACHE]
const OFFLINE_URL = '/offline.html'

// Pages and media accumulate between version bumps — without caps they grow
// until the browser evicts the whole origin (losing the offline page too).
// The caps keep the most recent entries; cache.keys() returns insertion
// order so the oldest are evicted first.
const MEDIA_CACHE_MAX_ENTRIES = 200
const PAGES_CACHE_MAX_ENTRIES = 50
const CACHE_LIMITS = {
  [PAGES_CACHE]: PAGES_CACHE_MAX_ENTRIES,
  [MEDIA_CACHE]: MEDIA_CACHE_MAX_ENTRIES,
}
// keys() scans are cheap but not free — only trim every N puts per cache.
const TRIM_EVERY_N_PUTS = 20

const PRECACHE_STATIC = [OFFLINE_URL, '/icons/icon-192.png', '/icons/icon-512.png']

// Cross-origin <img> fetches produce 'opaque' responses (status 0) — those are
// still valid to cache; 'error' responses are not.
const isCacheableResponse = (response) =>
  !!response && response.type !== 'error' && (response.type === 'opaque' || response.ok)

self.addEventListener('install', (event) => {
  event.waitUntil(
    Promise.all([
      caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE_STATIC)),
      // /login is precached so logged-out launches and offline navigations
      // paint instantly. Not via addAll: logged-in sessions get redirected
      // to /home, and caching that under the /login key would serve the
      // authed feed to the logged-out flow. Skip on redirect/failure — the
      // page still caches on first real visit.
      caches.open(PAGES_CACHE).then(async (cache) => {
        const response = await fetch('/login').catch(() => null)
        if (response?.ok && !response.redirected) await cache.put('/login', response)
      }),
    ]).then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((key) => key.startsWith('kitakits-') && !ALL_CACHES.includes(key))
              .map((key) => caches.delete(key)),
          ),
        ),
      // Starts the navigation fetch in parallel with worker startup —
      // without it every cold navigation pays the SW boot cost first.
      // Unsupported engines resolve the preload to undefined harmlessly.
      self.registration.navigationPreload?.enable().catch(() => {}),
      trimCache(PAGES_CACHE, PAGES_CACHE_MAX_ENTRIES),
      trimCache(MEDIA_CACHE, MEDIA_CACHE_MAX_ENTRIES),
    ]).then(() => self.clients.claim()),
  )
})

const putsByCache = new Map()

const trimCache = async (cacheName, maxEntries) => {
  const cache = await caches.open(cacheName)
  const keys = await cache.keys()
  const excess = keys.length - maxEntries
  if (excess <= 0) return
  await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)))
}

const putInCache = async (cacheName, request, response) => {
  if (!isCacheableResponse(response)) return
  const cache = await caches.open(cacheName)
  await cache.put(request, response.clone())

  const limit = CACHE_LIMITS[cacheName]
  if (!limit) return
  const puts = (putsByCache.get(cacheName) ?? 0) + 1
  if (puts >= TRIM_EVERY_N_PUTS) {
    putsByCache.set(cacheName, 0)
    await trimCache(cacheName, limit)
  } else {
    putsByCache.set(cacheName, puts)
  }
}

// A cache match only counts if it's fresh enough — the `Date` response
// header approximates when it was fetched. Unparseable/missing dates are
// treated as too old rather than too new.
const freshCachedMatch = async (request, maxAgeMs) => {
  const cached = await caches.match(request)
  if (!cached) return null
  const fetchedAt = Date.parse(cached.headers.get('date') ?? '')
  if (!Number.isFinite(fetchedAt)) return null
  return Date.now() - fetchedAt < maxAgeMs ? cached : null
}

// preloadResponse (navigations only, when navigation preload is enabled)
// resolves to a response already in flight from before the worker booted;
// it's preferred over a fresh fetch and falls back to fetch when absent.
const networkFirst = async (request, cacheName, fallbackUrl, maxAgeMs, preloadResponse) => {
  try {
    const preloaded = preloadResponse ? await preloadResponse.catch(() => null) : null
    const response = preloaded ?? (await fetch(request))
    await putInCache(cacheName, request, response)
    return response
  } catch {
    const cached = maxAgeMs
      ? await freshCachedMatch(request, maxAgeMs)
      : await caches.match(request)
    if (cached) return cached
    if (fallbackUrl) {
      const fallback = await caches.match(fallbackUrl)
      if (fallback) return fallback
    }
    return Response.error()
  }
}

const cacheFirst = async (request, cacheName) => {
  const cached = await caches.match(request)
  if (cached) return cached
  const response = await fetch(request)
  await putInCache(cacheName, request, response)
  return response
}

const staleWhileRevalidate = (event, request, cacheName) => {
  const network = fetch(request)
    .then(async (response) => {
      await putInCache(cacheName, request, response)
      return response
    })
    .catch(() => null)

  // Keep the worker alive until the revalidation lands in the cache.
  event.waitUntil(network)

  return caches.match(request).then(async (cached) => {
    if (cached) return cached
    const response = await network
    if (response) return response
    if (request.mode === 'navigate') {
      const fallback = await caches.match(OFFLINE_URL)
      if (fallback) return fallback
    }
    return Response.error()
  })
}

self.addEventListener('fetch', (event) => {
  if (DEV_HOST) return

  const { request } = event

  if (request.method !== 'GET') return
  // Media range requests (video scrubbing, HLS segments) must reach the network.
  if (request.headers.has('range')) return

  const url = new URL(request.url)

  // Next.js prefetches (RSC flight probes) are speculative — they abort all
  // the time, and responding with a network error just logs scary warnings.
  // Let them hit the network directly, untouched.
  if (request.headers.has('next-router-prefetch')) return

  if (url.origin === self.location.origin) {
    // Payload admin and API responses are auth-sensitive — always live.
    if (url.pathname.startsWith('/admin') || url.pathname.startsWith('/api')) return

    if (request.mode === 'navigate') {
      event.respondWith(
        networkFirst(
          request,
          PAGES_CACHE,
          OFFLINE_URL,
          PAGES_CACHE_MAX_AGE_MS,
          event.preloadResponse,
        ),
      )
      return
    }

    if (url.pathname.startsWith('/_next/static') || url.pathname.startsWith('/icons')) {
      event.respondWith(cacheFirst(request, STATIC_CACHE))
      return
    }

    // RSC flight payloads drive SPA navigations and router.refresh() — serving
    // them stale paints old data permanently (the fresh copy only lands in the
    // cache for next time). Always go to the network first; the cache is the
    // offline fallback.
    if (request.headers.has('rsc') || url.searchParams.has('_rsc')) {
      event.respondWith(networkFirst(request, PAGES_CACHE, OFFLINE_URL, PAGES_CACHE_MAX_AGE_MS))
      return
    }

    // Other same-origin GETs.
    event.respondWith(staleWhileRevalidate(event, request, PAGES_CACHE))
    return
  }

  // Cross-origin: cache images only (UploadThing/CDN media). Video streams and
  // anything else go straight to the network.
  if (request.destination === 'image') {
    event.respondWith(staleWhileRevalidate(event, request, MEDIA_CACHE))
  }
})

// The app posts CLEAR_CACHES on logout so cached authed pages can't leak to
// the next user of the device.
self.addEventListener('message', (event) => {
  if (event.data === 'CLEAR_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.map((key) => caches.delete(key)))),
    )
  }
})
