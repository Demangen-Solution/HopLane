# Reproducible browser smoke checks
From the repository root, run `npm ci` and `npm run build:web`. Install browser test tools separately so native/runtime dependencies stay small:

```bash
npm ci --prefix scripts/browser
npx --prefix scripts/browser playwright install chromium
node scripts/browser/check-integrated.mjs
node scripts/browser/check-shared.mjs
node scripts/browser/check-family.mjs
node scripts/browser/check-responsive.mjs
node scripts/browser/check-demo.mjs
node scripts/browser/check-install.mjs
node scripts/browser/offline-shell.mjs ./dist
```

These tests use only the synthetic demo or no-config protective screens. Use a clean export without real service credentials. They do not create real accounts, routes or trips. No screenshots or private tokens are retained.

For restricted Linux runners, `PLAYWRIGHT_TOOL_DIR` can point to a separately installed playwright-core and @sparticuz/chromium tool directory. The offline shell test uses that tool directory as its second positional argument: `node scripts/browser/offline-shell.mjs ./dist /path/to/browser-tools`. The standard Playwright install above works without a second argument.

## Signed-in role checks

`check-roles.mjs` drives the admin, driver, passenger and family screens against a local mock backend. The mock runs the real SQL migrations in PGlite with dummy users, so no Supabase project, account or outside host is used.

```bash
npm ci --prefix supabase/tests
EXPO_PUBLIC_SUPABASE_URL=https://backend.hoplane.invalid \
EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_test \
EXPO_PUBLIC_FAMILY_SHARE_WEB_URL=https://family.hoplane.invalid \
  npx expo export --platform web --output-dir dist-roles
node scripts/browser/check-roles.mjs ./dist-roles
```

It does not prove hosted Supabase auth, email delivery, real GPS, Android background tracking or voice alerts. Set `HOPLANE_QA_SCREENSHOT_DIR` to keep screenshots.
