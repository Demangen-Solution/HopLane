# Chingchi / Shared auto-rickshaw guidance
The dedicated route screen defaults to **Verified routes**, an exact-place
search using Supabase RPC `find_shared_guidance`. No configuration, empty
catalogue, invalid data, expired source, or unavailable backend returns no real
directions. The separate **Synthetic demo** tab uses the user's suggested
neighbourhoods only as example names. Its stops, route, fares and durations are
fictional and cannot be used for travel.

Migration 012 creates a static curated guidance catalogue and limits writes to
admin-only publish/unpublish procedures. The administrator must obtain evidence
and permission for use of actual route, stop sequence, walking distance,
transfer, fare and time information. Verify all legs against the referenced
source(s), enter the itinerary with exact connected endpoint names, enter
source URL for each ride (covering stops/fare/time), overarching source URL,
and set a review expiry no more than 90 days ahead. Publish via
`publish_shared_guidance`; pass the existing id to revise; use
`unpublish_shared_guidance` if information changes. Publish is the operator's
attestation, not automated truth verification. No records are seeded. Expired
or unverified records are excluded by the server and checked again in the
client. Prices/durations are estimates, not live availability or ETA.
Administrative RPC integration is ready for an authorized management UI, not
a full admin screen in this branch.

The route UI is only a static itinerary and manual step progression.
It does not read passenger GPS, request Smart Stops, write trips, offer rewards,
contact drivers, track vehicles, or book rides. No actual route data,
permissions, external account/backend access, or paid sources were obtained.

Run unit tests with `node --experimental-strip-types --test tests/shared*.test.ts`.
The optional database integration test requires PGlite + PostGIS and migrations
001–008: `PGLITE_MODULES=<absolute-node_modules> BASE_MIGRATIONS=<migration-dir> node scripts/check-shared-guidance.mjs`.
