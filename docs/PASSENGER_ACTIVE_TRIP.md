# Passenger active trip (production path)

After the verified catalogue successfully calls `start_transit_trip`, navigate to `/active-trip?tripId=<returned UUID>`. It is intentionally distinct from `/trip`, which is a synthetic demo. No provider configuration is needed to verify its graceful no-config screen: run the web export with no Supabase public environment variables, load `/active-trip`, confirm that "Live service not configured" appears and the screen has no waiting or GPS controls.

Apply migrations 001–011 to an isolated Supabase development project before testing authenticated integration. SQL 011's `get_active_trip_context` reads only the authenticated owner's trip, ordered legs, and current leg details. It lists active verified vehicles on that route with a live shift and active assignment, with an observed timestamp and GPS coordinates only if the fix belongs to the shift. It does not reveal driver identity or other passengers' records. Coordinates are shown as straight-line distances, not street directions or ETA predictions.

- A fresh foreground GPS fix is required for sending a waiting request. Select a specific eligible bus to target it or use the any-matching-bus action. The existing server validates proximity and selected bus eligibility; the waiting intent expires after 15 minutes.
- Select the actual bus and confirm boarding; server acknowledgment clears waiting counts for other drivers.
- While foreground GPS is explicitly enabled, current walk or boarded bus legs automatically attempt progress when near the server target. The existing server requires two accurate, distinct fixes and ordered completion. GPS is stopped on navigation away, app background, completion or cancellation. No passenger location history is persisted by this client.
- A failed or outdated server read disables waiting, boarding, cancel and GPS progress mutations. Old positions are clearly marked stale. No offline mutation queue for waiting or arrival is added: these operations require current GPS and live authorization.
- Completion and reward points are read from the server; the client cannot mint, duplicate, or credit points.
- Real bus GPS and connected-device validation require a development Supabase project with verified source data and a real handset; no remote service credentials or test passengers are included. Family sharing remains a separate feature; rewards cannot be redeemed.

Browser no-config smoke: `npm run build:web`, serve `dist` on localhost with history fallback and navigate to `http://localhost:PORT/active-trip?tripId=00000000-0000-0000-0000-000000000001`. Confirm the unavailable screen, then use Journey planner to enter the unchanged synthetic demo.
