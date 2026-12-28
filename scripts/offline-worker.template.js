// Generated into the Expo web export. Do not cache arbitrary runtime responses.
const PREFIX = 'hoplane-static-shell-';
const CACHE = PREFIX + __SHELL_VERSION__;
const ASSETS = __SHELL_ASSETS__;
const ASSET_PATHS = new Set(ASSETS);
// Explicit SPA shell navigation paths, including planned account/admin screens.
// Never intercept an unknown endpoint (notably /api).
const ROUTES = new Set(['/', '/index.html', '/trip', '/driver', '/account', '/admin', '/verified-driver', '/family', '/active-trip', '/passenger-planner', '/shared-transport', '/plan', '/about', '/for-drivers', '/shop', '/privacy', '/terms']);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    try {
      // Credentials omitted: this is a public static build, not account data.
      await cache.addAll(ASSETS.map(url => new Request(url, {
        credentials: 'omit', cache: 'reload', redirect: 'error',
      })));
    } catch (error) {
      await caches.delete(CACHE);
      throw error;
    }
  })());
  // No skipWaiting. Existing tabs stay on their own complete build.
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // Cache only exact prebuilt files, never a query-string variant.
  if (!url.search && ASSET_PATHS.has(url.pathname) && request.mode !== 'navigate') {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match(url.pathname)) ?? fetch(request)));
    return;
  }
  // The same public shell is used for allowlisted SPA URLs; no personalized
  // navigation response is ever persisted. Offline direct entry remains usable.
  if (request.mode === 'navigate' && ROUTES.has(url.pathname.replace(/\/$/, '') || '/')) {
    event.respondWith(caches.open(CACHE).then(async cache => (await cache.match('/index.html')) ?? fetch(request)));
  }
});
