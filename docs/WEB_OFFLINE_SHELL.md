# Exported web offline shell

`npm run build:web` exports Expo and then creates `dist/hoplane-sw.js`, a
content-versioned service worker, plus its registration helper. The helper is
injected into the exported index only; no native UI or layout hook is necessary.
Serve the entire dist on HTTPS or localhost, at the root of the origin. The
build is a SPA; configure the host's normal navigation fallback to index.html.
Do not route the worker URL to HTML; serve it as JavaScript.
`vercel.json` sets this up for Vercel: the build, the SPA fallback for paths
without a file extension, and basic security headers. `EXPO_PUBLIC_SUPABASE_URL`
and `EXPO_PUBLIC_SUPABASE_ANON_KEY` are project environment variables there.

After the first online visit and successful service-worker installation, the
user can reopen the public app shell and use its bundled demo route fixtures
without a connection. Static JS/CSS/image/font build assets and two explicitly
named MapLibre worker scripts are cached. No API calls, authenticated responses,
private data, dynamic location data, remote map tiles, or tile bulk downloads are
cached by the worker. Asset query variants and unknown navigation paths are
not intercepted. Explicit SPA routes are listed in the worker template; update
that list when adding routes. Do not add tokenized/private endpoints to it.

The service worker intentionally does not skip waiting on updates. New versions
are staged in a separate cache, then old same-app shell caches are deleted only
upon activation after old clients release the prior worker. Other cache names
are not touched. Cache population is all-or-nothing; a failed installation
leaves a previous working version intact. Keep static shell URLs public and
immutable in the hosting setup; authenticated API endpoints must remain separate.

This is not a guarantee that browser storage survives user deletion or OS
eviction. It is not offline AI, realtime GPS, remote maps, authentication,
or ride-provider integration. The route UI must clearly label synthetic routes
and stale bus observations. Offline actions and session persistence are handled
by the separate offline-sync feature, not this service worker.

Tests: `npm test` includes generation allowlist/version tests. Browser regression
script `scripts/browser/offline-shell.mjs` accepts an exported directory and a
separate tooling package directory containing playwright-core and
@sparticuz/chromium. Run after export:
`node scripts/browser/offline-shell.mjs ./dist /path/to/browser-tooling`.
It serves a disposable localhost app and mock API, verifies first online
installation, reloads with actual browser networking disabled, completes the
route-planner search, confirms API exclusion, and asserts no JS page errors.
