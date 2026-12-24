# Karachi transit data

The planner's built-in route lists are described in [data/routes/SOURCES.md](../data/routes/SOURCES.md). The rules below are for the verified catalogue, which powers tracking and waiting.

- The primary official directory is https://www.smta.gos.pk/route-map (checked 23 December 2026). It lists R12 through Landhi, for example, but the index and map may represent different service variants. Verify direction, stop coordinates, fares, timetable and actual operation with an authorized provider before enabling routing. This project does not copy third-party maps or claim an official relationship.
- https://pakbus.app/data offers GTFS and route catalogues, but requires permission for revenue-intended applications. Because HopLane plans ad revenue, no PakBus data is imported or shipped without written authorization. A generic GTFS importer is provided for any permission-cleared feed.
- Current route-engine tests use explicitly fictional fixtures. No real rider should rely on them. Unknown waits remain unknown; import results must be reviewed and validated, with an explicit estimate or authorized schedule input before enabling route planning.
- Data contract: each route includes ordered stop IDs, direction/pattern, known fare or unavailable, segment times with provenance, verified timestamp, feed service dates and source permission. Never silently guess missing data with an LLM. Use offline cached versions only with freshness labels.
