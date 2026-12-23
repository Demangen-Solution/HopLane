# Reproducible browser smoke checks
From the repository root, run `npm ci` and `npm run build:web`. Install browser test tools separately so native/runtime dependencies stay small:

```bash
npm ci --prefix scripts/browser
npx --prefix scripts/browser playwright install chromium
node scripts/browser/check-integrated.mjs
node scripts/browser/check-shared.mjs
node scripts/browser/check-family.mjs
node scripts/browser/check-responsive.mjs
node scripts/browser/offline-shell.mjs ./dist
```

These tests use only the synthetic demo or no-config protective screens. Use a clean export without real service credentials. They do not create real accounts, routes or trips. No screenshots or private tokens are retained.

For restricted Linux runners, `PLAYWRIGHT_TOOL_DIR` can point to a separately installed playwright-core and @sparticuz/chromium tool directory. The offline shell test uses that tool directory as its second positional argument: `node scripts/browser/offline-shell.mjs ./dist /path/to/browser-tools`. The standard Playwright install above works without a second argument.
