# QA and release gates

## Verified locally (synthetic fixtures; not production)
- Domain and adapter tests: route ranking, hard budget/deadline, directional stops, transfer chain, route search limit, auth, Smart Stop waiting/boarding, ETA, rewards, offline storage, voice intent/capture, family consent, shared static mode and operating rules.
- PostgreSQL-compatible PGlite + PostGIS regression checks: migration application from a blank fixture, role and ownership boundaries, verified routes and schedules, waiting deduplication, driver assignment and shift, GPS freshness, trip progression, one reward, family expiry/revocation, shared guidance provenance/expiry, ETA and driver upcoming stop. Account deletion removes one person's records only. All 21 migrations applied in order against the fixture and Realtime publication permissions validated. This is not a hosted Supabase test.
- Production web export and headless Chromium: mobile-size end-to-end **simulated** bus journey; matching route waiting, driver aggregate, offline stale marker and reconnect, boarding clears wait, second bus transfer, arrival and persistent demo coins; separate synthetic Chingchi guidance, no waiting/vehicle tracking; real-mode auth/admin/driver/trip/shared/family fail-closed without service; family fragment removal; real offline reload after initial online load with private/API content uncached.
- Responsive browser checks at 360, 768 and 1440 pixels, no horizontal overflow on home and shared route. This is not physical handset testing.
- Indexed route search benchmark (synthetic 20 lines / 40 stops): 8 valid ranked options within 138 ms on the local run; small-network exhaustive oracle checks and two-transfer fixture pass. This is not a Karachi network load test or server capacity claim.
- Android native project generation and location/microphone/foreground-service manifest permissions. No APK or installation verified.
- GitHub CI: pull-request quality gates before each merge, database jobs for changed migrations; no merge on failed checks.

## Not run / needs real services or device
- Live Supabase Auth, email confirmation, edge functions, RLS and database on a dedicated project; actual backend errors and realtime subscriptions.
- Verified/licensed route stops, operating schedules, fares, shared-mode catalogue entries and road map geometry. User-proposed sample locations are synthetic until operator verification.
- AI model/keys and actual microphone/transcript, provider retention policy and distributed quota. No bundled secret keys.
- Android SDK build, install, lock-screen GPS and voice alerts, permissions denial/revoke, foreground service stop on shift end and network recovery; actual route ETA accuracy.
- Real family HTTPS link and location-consent behavior during actual trip.
- Production load/battery/network tests, app-store release signing, provider booking partnerships, ads and redeemable coins.
- Confirm hackathon rules and submission format before actual submission.

## Reporting rules
Distinguish local fixtures, browser simulation, CI, and real hosted/device checks; never count a successful build as a live-service or physical-device pass. A private GitHub source repository is not a deployed public application.

## Dependency audit
The initial `npm audit --omit=dev` identified 14 advisories traced to Expo build-tool dependencies (plist and minimatch, including indirect entries). A suggested automatic framework downgrade was deliberately rejected. Scoped overrides for `simple-plist → plist 5.0.1` and `@expo/fingerprint → minimatch 11.0.10` preserved the Expo/React Native versions. An isolated install with the final lockfile reported **0 known advisories**; Node 24 plist/xcode/minimatch and Expo fingerprint compatibility checks passed. Android/iOS prebuild passed with the interim same-major minimatch patch. The final locked dependency tree was reused locally for the complete unit/typecheck/web export pass; the clean GitHub CI install checks the release revision. This is an advisory scan, not a guarantee against application vulnerabilities or a device certification.

The historical integrated revision described here contained 91 passing tests. Refer to the latest audit report and exact CI commit for current counts. Browser checks are reproducible using the isolated tooling described in [scripts/browser/README.md](../scripts/browser/README.md). They also verify that the family token fragment is removed from the address bar. The static web export is approximately 3.4 MiB on disk across all routes/assets; this is not an Android APK size or measured real-world data use.

Verified-map renderer smoke: an explicit temporary synthetic GPS fixture was built separately, rendered a MapLibre canvas and current bus point, accepted another synthetic fix, then switched the marker legend to last-known on disconnect. Zero external style/tile requests and page errors were observed with default local style. The temporary fixture was removed from application source before the final export. This verifies the renderer and freshness display, not real bus movement.

OpenAI provider verification: default server route uses authenticated Responses structured extraction and bounded M4A transcription; the optional Gemini adapter remains explicitly selectable. Targeted mocked tests passed, including provider failure handling and AAC-LC ADTS to M4A remux. A synthetic 16 kHz mono AAC sample remux was identified and decoded without errors by local media tools. No OpenAI key, actual API request, billed usage or real microphone was used. Configure provider project spending limits and a distributed quota before exposing voice endpoints to public users.
