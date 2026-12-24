# HopLane
**Manzil bolo, raasta hum batayenge.**

HopLane is a Karachi-focused, voice-assisted, offline-first public transport journey planner. It helps passengers plan from a confirmed origin to a destination, compare budget and time, navigate bus transfers, and tell an approaching verified bus when they are waiting. Shared Chingchi and auto-rickshaw guidance is a distinct mode for static stops, transfers, estimated fares and walking, without booking, waiting signals, or vehicle tracking.

## Run the local demonstration
```bash
npm ci
npm run test
npm run typecheck
npm run build:web
npm run web
```
The Expo app shares web and native React Native code. Android development builds require the native SDK and device verification. A previous online load is required for the web offline shell.

**The sample journeys are explicitly synthetic.** Do not use them for actual Karachi travel. Actual routes, stops, schedules and fares require operator-confirmed data and a configured Supabase project. The verified catalogue refuses incomplete or expired data. Bike/car booking, partner redemption and monetization are future roadmap items.

## Website and app
On the web, `/` is the landing page, with `/for-drivers` and `/about` beside it (`src/landing/`). The planner is at `/plan`. The installed Android app has no website pages and opens on the planner. Colours, type and shared pieces live in `src/ui/`.

## Architecture
- Expo, React Native, TypeScript, Expo Router, MapLibre, native GPS
- Supabase Auth, PostgreSQL/PostGIS, role-based RLS, atomic RPCs, scoped Realtime signals
- Server-only OpenAI, OpenRouter or Gemini voice services, editable text fallback
- Offline public static data snapshots with source expiry; no false live GPS when disconnected

[Demo and handoff](docs/DEMO_AND_HANDOFF.md) · [Blueprint](docs/PLAN.md) · [Admin operations](docs/ADMIN_OPERATIONS.md) · [Shared transport](docs/SHARED_TRANSPORT.md) · [Driver tracking](docs/DRIVER_TRACKING.md)
