# Admin operations

Apply `009_admin_operations.sql` after the core and driver migrations (and any lower-numbered migrations). It adds stop provenance columns and six administrator-only narrow RPCs without granting direct table writes.

- `admin_create_route` creates a draft, explicitly real or demo; real routes require a verified HTTPS source.
- `admin_create_stop` validates coordinates and records optional provenance; only sourced stops can be linked to real routes.
- `admin_append_route_stop` serializes append operations per route, rejects duplicate stops, requires zero minutes for the first stop and a positive interval for subsequent stops.
- `admin_set_fare` validates PKR fare and real-data provenance. Draft publication requires at least two stops and a fare.
- `admin_publish_route` activates a complete draft. Published stops and fares are immutable through these functions to avoid changing existing trip legs; route versioning/retirement awaits a dedicated feature with active-trip checks.
- `admin_register_bus` requires an active route, explicit operator verification, and a unique case-insensitive bus label on that route. Reuse the existing `assign_verified_driver` RPC once identity was verified. An authenticated verified driver can then start its assigned vehicle's shift.
- All successful changes append an administrator-visible audit event. Authentication and role checks happen server-side even if a client manipulates its UI.

The operator must independently verify real source permissions, observed stop locations, schedule, fares, bus registration and driver identity. A box checked in the UI does not constitute verification. Never use demo data as travel advice.

## UI

`src/admin/AdminOperations.tsx` exports a self-contained React Native component. Mount from the admin route or tab after connecting the shared authenticated account/profile provider. Pass `role` from the server profile and an adapter `rpc(name,args) => supabase.rpc(name,args)` (normal user session only). It is intentionally not available with a missing backend or missing administrator session. It offers seven narrow operations and asks the operator to review before saving, with returned identifiers copyable via the native text selection on supported platforms. The panel does not require a service role key, direct database writes, or a different authentication system.

## Lists and corrections

Migration 027 adds a list of the live routes with their stops, buses and drivers, and fills the ids into the form. From it an admin can take a driver off a bus, switch a bus off (both end a running shift), and take a published route offline to rename it, remove its last stop or change its fare. A route stays online while a trip or a shift uses it.

The coin shop panel sets prices and stock and closes orders: [REWARDS.md](REWARDS.md).

## Verification

`node supabase/tests/admin.check.mjs` uses the local PGlite/PostGIS and auth shim dependencies from the core migration tests. It does not call Supabase or real providers. Integration against a disposable actual Supabase environment, auth session routing, and browser/device interaction remain required.

Overnight service: enter a closing time earlier than the opening time (for example 18:00 to 01:00). The days are the days on which service starts, so Friday 18:00 to 01:00 ends early on Saturday.
