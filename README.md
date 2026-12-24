# HopLane
**Manzil bolo, raasta hum batayenge.**

HopLane is a Karachi-focused, voice-assisted, offline-first public transport journey planner. It helps passengers plan from a confirmed origin to a destination, compare budget and time, navigate bus transfers, and tell an approaching verified bus when they are waiting. Shared Chingchi and auto-rickshaw guidance is a distinct mode for static stops, transfers, estimated fares and walking, without booking, waiting signals, or vehicle tracking.

## Run it locally
```bash
npm ci
npm run test
npm run typecheck
npm run build:web
npm run web
```
The Expo app shares web and native React Native code. Android development builds require the native SDK and device verification. A previous online load is required for the web offline shell.

## Karachi routes
The planner holds 201 real routes: 17 Peoples Bus routes, the Green and Orange metro lines, and 108 local bus and 74 chingchi routes from riders' lists, which the app marks as unconfirmed. It gives stop names, changes and reported fare ranges. Operators don't publish times or exact boarding points, so it gives none. A search for an area such as Lyari shows its stops, mosques, grounds and markets, and each place leads to its nearest listed stop. [Sources and terms](data/routes/SOURCES.md).

The app needs a free account; the website pages don't. A finished trip of 10 minutes or more earns 10 points, up to 4 trips a day, counted by the server. The rider reports these trips, so points have no cash value.

Bus tracking and "I'm waiting" are a separate, checked catalogue in Supabase, which an admin fills and publishes. It refuses incomplete or expired data. Bike/car booking, partner redemption and monetization are future roadmap items.

## Website and app
On the web, `/` is the landing page, with `/for-drivers` and `/about` beside it (`src/landing/`). The planner is at `/plan`. The installed Android app has no website pages and opens on the planner. Colours, type and shared pieces live in `src/ui/`.

## Architecture
- Expo, React Native, TypeScript, Expo Router, MapLibre, native GPS
- Supabase Auth, PostgreSQL/PostGIS, role-based RLS, atomic RPCs, scoped Realtime signals
- Server-only OpenAI, OpenRouter or Gemini voice services, editable text fallback
- Offline public static data snapshots with source expiry; no false live GPS when disconnected

[Demo and handoff](docs/DEMO_AND_HANDOFF.md) · [Blueprint](docs/PLAN.md) · [Admin operations](docs/ADMIN_OPERATIONS.md) · [Shared transport](docs/SHARED_TRANSPORT.md) · [Driver tracking](docs/DRIVER_TRACKING.md)
