# HopLane
**Manzil bolo, raasta hum batayenge.** (Tell us where you're going, we'll show the way.)

HopLane finds which Karachi bus, metro line or chingchi to take, where to change and what it should cost. It is an entry for CodeStorm Karachi, track Safar Saathi (smart transportation).

**[Live website](https://hoplane.demangen.com)** · **[Planner](https://hoplane.demangen.com/plan)** (needs a free account) · **[Android APK](https://hoplane.demangen.com/download/hoplane.apk)** (test-signed)

![The planner on a computer, showing Lee Market to Saddar](docs/images/planner-desktop.png)

| Plan | Pick a stop in an area | Compare buses | Follow the trip |
| --- | --- | --- | --- |
| ![Planner with example trips](docs/images/phone-planner.png) | ![Lyari and its stops](docs/images/phone-area.png) | ![Buses from Lee Market to Saddar](docs/images/phone-results.png) | ![Journey with a change at Garden](docs/images/phone-journey.png) |

## The problem
Karachi's buses are run by many operators, and most local buses and chingchis have no official map or list. Riders depend on asking around: which bus goes there, where to change, and what the fare should be.

## The solution
Type or say a place, in English, Roman Urdu or Urdu. HopLane finds the closest listed stop and compares trips by changes, stops or fare, across official and local routes together. It marks every route that comes from riders' lists as unconfirmed, and says when it doesn't know something.

## Key features
- **Trip planner** on 201 routes, with up to two changes, a budget, and a buses-only choice.
- **Area and place search.** Lyari opens its stops, mosques, grounds and markets, and a place leads to its nearest listed stop.
- **Interchangeable buses on one card**, such as "51 / 51-A / 55, then Mashriq".
- **Step-by-step trip** that survives a restart and works offline once loaded. The rider moves it along; nothing is tracked.
- **Urdu voice input** that fills in the destination and budget for the rider to check.
- **When the bus may come**, estimated from other riders' taps.
- **Chingchi guide**, and **coins** for finished trips that buy HopLane shirts, caps and mugs. Coins can't be changed into cash.
- **Live bus panel** for drivers, passengers and admins: "I'm waiting", arrival estimates and family sharing links. It has been tested against a test backend only, not yet with a real driver and bus.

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

The app needs a free account; the website pages don't. A finished trip of 10 minutes or more earns 10 coins, up to 4 trips a day, counted by the server. The rider reports these trips, so an admin looks at each coin shop order before anything is sent.

Bus tracking and "I'm waiting" are a separate, checked catalogue in Supabase, which an admin fills and publishes. It refuses incomplete or expired data. Bike/car booking, partner redemption and monetization are future roadmap items.

## Website and app
On the web, `/` is the landing page, with `/for-drivers` and `/about` beside it (`src/landing/`). The planner is at `/plan`. The installed Android app has no website pages and opens on the planner. Colours, type and shared pieces live in `src/ui/`.

## Tech stack
- **App:** Expo, React Native, React Native Web, TypeScript, Expo Router, MapLibre, GSAP
- **Backend:** Supabase Auth, PostgreSQL/PostGIS with role-based row security, Realtime and Edge Functions
- **Hosting and builds:** Vercel for the website, GitHub Actions for checks and the Android APK
- **Offline:** cached public route data with an expiry, and no false live GPS when disconnected

## AI tools used
- **Claude (Claude Code)** wrote code, tests and docs. Its commits carry the author `Claude` or a `Co-Authored-By: Claude` line.
- **Inside the app,** speech is turned into text and then into a destination, budget and preference by a server-side AI service. OpenAI, OpenRouter, Gemini and Groq are supported; the hosted version is set up with Groq. The planner itself uses no AI: it searches the route lists.
- **ElevenLabs** made the Urdu voice-over of the demo video.

## Built before and during the hackathon
The hacking window was 24 December 8:00 PM to 25 December 6:30 AM PKT. This split follows the commit times in `git log`. A large part of HopLane existed before the window.

**Built before the hackathon** (23 December 8:20 PM to 24 December 3:18 PM, 186 commits without merges)
- Accounts, roles, the database and its security rules
- The first planner, on demo buses, and the voice destination feature with OpenAI and OpenRouter
- The live bus system: driver GPS, "I'm waiting", arrival estimates, upcoming-stop voice, admin screens and maps
- Family sharing links, the first rewards code, the chingchi guide and offline support
- The Android build workflow, the automated checks and a round of audit fixes

The Karachi route lists were also collected on 23 December. They went into the app during the window.

**Built during the hackathon** (from 25 December 12:01 AM)
- Planning on 201 real Karachi routes, replacing the demo buses
- Search by area, mosque, ground, market and other places
- The landing page, the website pages and one new design for the whole app
- Better Urdu speech and understanding, and Groq as a voice provider
- Points for finished trips, required sign-in and account deletion
- Hosting at hoplane.demangen.com, and an Android app that riders can download there
- A private family link for trips on the listed routes, and a driver panel that works with keyboard and screen readers
- Planner polish: Enter key, clearer area choice, scrolling to results, grouped buses and example trips. The APK on the site was built before this last step.

To check it: `TZ=Asia/Karachi git log --no-merges --date=local`

[Demo and handoff](docs/DEMO_AND_HANDOFF.md) · [Blueprint](docs/PLAN.md) · [Admin operations](docs/ADMIN_OPERATIONS.md) · [Shared transport](docs/SHARED_TRANSPORT.md) · [Driver tracking](docs/DRIVER_TRACKING.md) · [Beta launch](docs/BETA_LAUNCH.md) · [Android signing](docs/ANDROID_SIGNING.md) · [Google Play](docs/PLAY_STORE.md) · [Bus times](docs/BUS_TIMES.md) · [Coins](docs/REWARDS.md)
