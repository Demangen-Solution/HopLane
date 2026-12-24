# HopLane hackathon demonstration and handoff

## One city, one conversation, one journey
HopLane reduces uncertainty for Karachi public transport: confirm a destination, choose a budget and time preference, see the journey, and follow each stop and transfer. Bus customers can indicate that they are waiting; approaching verified bus drivers receive aggregate stop counts. Shared Chingchi and auto-rickshaw guidance is a separate static mode: no waiting signals or tracking.

## Run locally
From the project root, use Node 24 and run:
```sh
npm ci
npm run typecheck
npm test
npm run build:web
npm run web
```
Open the URL printed by Expo. The production export in dist is static and requires an SPA fallback for client routes. A previous online load is required for offline app-shell caching. Do not use an earlier browser cache as evidence of a new build.

## Demo story
1. Open the planner. Choose Tower as the start, then type or say Bahria Town.
2. Compare the trips. R4, then EV4 has one change at Sohrab Goth. Try a budget, "Lowest fare" and "Buses only".
3. Start the journey. Tap "I'm on R4", "I got off at Sohrab Goth", "I'm on EV4" and "I've arrived". The rider moves the trip along; nothing is tracked. It survives a restart and works offline.
4. Open Rickshaw and search a place, in Urdu if you like, to see the chingchi routes that pass it.
5. Show the live planner, driver and admin screens separately. Tracking and waiting counts need a published route, a signed-in driver and a phone.

## Real service configuration
- A dedicated Supabase development project, migrations applied in order, public URL and public anon/publishable key configured via EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY. Never paste service role keys into the Expo bundle.
- Server secrets for voice intent/transcription: AI_PROVIDER=openai (default), OPENAI_API_KEY, OPENAI_INTENT_MODEL and OPENAI_AUDIO_MODEL; OpenRouter or Gemini optional. For OpenRouter set server-only AI_PROVIDER=openrouter, OPENROUTER_API_KEY, OPENROUTER_INTENT_MODEL (explicit structured-output model slug) and OPENROUTER_AUDIO_MODEL (explicit STT slug accepting M4A). No automatic model choice or fallback to a different AI service. Set spending limit and verify provider compatibility before live use. Audio requires explicit send consent. No audio/voice verification until actual devices and endpoints are tested.
- Licensed or operator-verified route stops, schedules, fares and shared routes, verified before real journeys.
- Android SDK/development build, actual phones, location permissions, active shift tests, network loss/reconnect and lock-screen GPS verification. Native project generation alone does not produce an installable APK.
- Confirm organizer submission deadline and AI/prebuilt-code rules before submitting. Do not upload secrets, personal recordings, or production passenger data.

## Pitch
“Manzil bolo, raasta hum batayenge.” Show one complete bus journey with a change, then the chingchi routes. The differentiator is a journey assistant adapted to public transport, not a fake live bus map. Future ride-hailing partnership and coin redemption are explicitly future work.

## Android APK build option
The manual GitHub Actions workflow builds a release-like, test-signed APK with its JavaScript bundle embedded, rather than a debug APK that normally needs Metro. The workflow checks that the APK contains the bundle and that its signature verifies before uploading the artifact. It is manual; check available Actions minutes before dispatch. Optional development mode requires repository variables HOPLANE_DEV_SUPABASE_URL and HOPLANE_DEV_SUPABASE_PUBLISHABLE_KEY, or the same two values typed when starting the workflow (publishable client values only, never service role or AI keys). With Android Studio/SDK and JDK installed, run `npx expo prebuild --platform android`, then `./gradlew assembleRelease` (or `gradlew.bat assembleRelease` on Windows) in android. Expo's default generated test signing is not suitable for production release. This workflow is not a physical device test. Install the exact artifact with Metro stopped and USB disconnected; test locked-screen location and audio on real hardware before claiming mobile reliability.

## Family and driver consent
Family sharing is owner-enabled and off by default. A passenger may create a progress-only or explicit GPS link for 5–120 minutes, and manually share it with a trusted person. The viewer is read-only; it strips the token fragment from the address bar and never requests the recipient's location. Pause or revoke sharing at any time. Older location can remain visible briefly after pause, marked stale; revocation or trip completion clears it. Native needs the public HTTPS web origin in `EXPO_PUBLIC_FAMILY_SHARE_WEB_URL`; it is not a secret.

Driver upcoming-stop and ETA estimates use verified ordered stops, fresh accurate GPS and heading. Ambiguity, stale observations or reversal suppress announcements/estimates. Automatic voice announcements are coalesced and attempted from the Android location task; real locked-screen playback must be tested on a phone. Chingchi/shared rickshaw never uses waiting, tracking or live ETA.

## Local static preview without a development server
After exporting the web build, use Python 3 to run `python scripts/serve-demo.py --root dist` from the repository root (Windows may use `py`). Open http://127.0.0.1:8765/ in the browser. The server binds only to localhost and provides a fallback for application routes. For the offline judge demo, visit while connected once, allow the static app shell to install, then disconnect and reload the same address in the same browser profile. Keep the local server terminal open. A first-ever offline visit or double-clicking index.html is not a supported offline test.
