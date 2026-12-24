# HopLane – implementation blueprint

## Product and acceptance flow
1. Passenger signs in, confirms location or manual origin, speaks or types precise destination/landmark, confirms a resolved place pin. Ask PKR budget, arrival-by time, and comfort preference; allow edits. Compare bus options; bike/car Coming Soon (do not display provider quotes as live without an approved integration).
2. Plan cheapest, fastest or balanced available bus journey with walking, routes/directions, stops, transfer list, estimated fare and elapsed time. A route database/graph is authoritative; AI only interprets intent and explains the computed result.
3. Start journey; guide walking to stop. Show approaching matched buses and stale timestamp if disconnected. At stop, passenger may explicitly choose specific vehicle or any compatible bus on current route and direction, then tap I'm waiting. Server creates one expiring waiting intent. Aggregate count only goes to matching upcoming bus drivers. Voice alert for relevant authorized stop, rate limited/coalesced, never requires driver interaction while moving.
4. Passenger confirms actual boarding, optionally select actual vehicle; atomic transition clears waiting intent for all other drivers. Walking/ride/transfer legs advance via accurate GPS proximity, with manual correction; do not auto-complete on inaccurate or stale positions. Replan/cancel if missed bus. Arrival completes trip and ends sharing; reward ledger earns once for verified eligible trip. Demo rewards are not cash or redeemable. Family tracking is private opt-in expiring link; do not infer rider location from bus alone.
5. Driver uses normal signup plus admin-approved role and vehicle assignment; separate minimal screen. Start/stop tracking, route/direction, connection, upcoming aggregate passenger count; audible notifications only. Android foreground location service requires permission/visible notification; stop on shift end. Offline queues GPS data; never present stale coordinates as live. Track vehicle only while authorized on-duty session exists; GPS and battery/network caveats explicit.
6. Admin manages validated buses, assignments, stops, routes, fare estimates, alerts and reward settings. No external provider account linking, payments, ad SDK, or live ride booking in hackathon scope.

## Stack and architecture
Expo React Native + TypeScript + Expo Router, web build via React Native Web. MapLibre native & web adapters, Expo Location with native foreground service. Supabase Auth, PostgreSQL/PostGIS, RLS, server-side RPC/edge functions, Realtime scoped by active route. OpenAI (default) or explicitly configured OpenRouter/Gemini only through protected server endpoint (no embedded API key); voice/text fallback. Native AsyncStorage for public/offline data and SecureStore for auth; browser localStorage for public/offline data and memory-only auth (plus static service-worker cache). Route data cached and versioned; offline map only if tiles license allows download. Offline playback/ETA labelled estimate or data unavailable. Demo simulation explicitly labeled.

## Data model
profiles(id=auth uid, display_name, role); routes(id,name,direction,source,verified_at); stops(id,name,location); route_stops(route_id,stop_id,sequence,distance_along_route); service_windows(route_id,days,start,end); fare_rules(route_id,amount_pkr,source,verified_at); vehicles(id,route_id,label,verified); driver_assignments(driver_id,vehicle_id,active); shifts(id,vehicle_id,driver_id,start,end,status); vehicle_positions(shift_id,location,speed,heading,accuracy,observed_at,received_at); trips(id,passenger_id,origin,destination,budget,arrival_by,comfort,status,version); trip_legs(id,trip_id,sequence,kind,route_id,boarding_stop,alighting_stop,status); waiting_intents(id,trip_id,leg_id,stop_id,route_id,direction,vehicle_id nullable,state,expires_at); reward_ledger(id,passenger_id,trip_id,points,unique trip id); share_tokens(id,trip_id,token_hash,expires_at,revoked_at); audit_events(id,actor_id,action,entity_id,time). RLS default deny, server verifies driver/shift/route, no public raw passenger GPS. Public bus view field whitelist and current shift only. Reward/boarding transitions transactional/idempotent.

## PR roadmap (each one branch, review and CI gate)
01 chore/foundation: Expo web and Android build proof, CI, formatting, strict types, environment template.
02 feat/domain-schema: migrations, seed fixtures, roles, RLS; policy regression tests.
03 feat/auth: normal signup/login, verified driver assignment, admin permission checks.
04 feat/route-data: sourced stops, route directions, fares and data validation; explicitly simulated fixtures separate.
05 feat/route-engine: graph routing, transfers, budget/time/comfort ranking, no-route and inaccessible data cases.
06 feat/voice-intent: Configured AI server endpoint, text fallback, confirm exact destination and prefs, validation.
07 feat/passenger-planner: location permission/manual origin, destination, option cards and route details.
08 feat/maps-navigation: mobile/web map adapters, trip state machine, walks/transfers/arrival, manual correction.
09 feat/driver-session: verified assignment, foreground GPS start/stop and shift expiry (two device test).
10 feat/realtime-vehicle-eta: fresh/stale location, route-distance ETA with stop dwell, scoped subscription/backoff.
11 feat/smart-stop: specific/any matching bus, waiting expiry/cancel, atomic boarding clears all counts.
12 feat/driver-audio: next authorized stop announcements, dedupe/coalesce, audio/test notification.
13 feat/offline-sync: downloaded route data, queued idempotent events, reconnect, stale handling.
14 feat/rewards: one ledger credit per verified trip, wallet, no redemption until partnership.
15 feat/family-share: tokenized, revocable expiring link; only if core green and time permits.
16 feat/admin: route/fare and bus assignment controls with audit, data validation.
17 test/e2e-demo: synthetic two-phone demo and browser smoke, load and offline cases, report.
18 chore/release: version/tag, source ZIP, instructions, build artifacts, honest demo limitations.

## Release gates
Before merge: issue/problem + acceptance criteria, small diff, typecheck/lint/unit tests, relevant browser tests, migration/role tests, screenshots or device evidence. Never merge failed gate; preserve main known-good tag per merge. Keep PR descriptions: change, tests run + PASS/FAIL/NOT RUN, rollback and known caveats. Bisect between known good and bad merge if regression. No fabricated success. First timebox tests: web export and Android development build, real GPS screen locked with consent, route data source permission. If native toolchain/cloud build unavailable, report blocked rather than claim APK done. Core demo: precise destination -> route -> waiting count -> two devices -> board clears -> transfers -> arrive -> coins; offline reconnection and no fake live GPS.

## Deadline
Submission target 25 December 06:00 PKT, per Mustafa. Prioritize demonstrable core and real testing; future partner bookings/ads/redemption explicitly unavailable. All implementation/PR work should use isolated branches and a private repository when destination is confirmed.
