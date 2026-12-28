# When will the bus come?

Nobody publishes times for the listed routes, so riders' taps answer (migration 025).

- **A bus on its way.** When a rider taps "I'm on W-11", others further down the same direction see a range for the next 60 minutes at most. It is the straight-line distance through the stops in between, times 1.3, at 10 to 22 km an hour, less the time since the tap. These three numbers are assumptions; correct them in `src/routes/busArrival.ts` once there are real trips to compare. 385 of the 830 stop names have a known place. The others give no such estimate.
- **The usual wait.** The middle half of the waits riders reported in 60 days, from at least three riders, near this time of day if there are enough.
- **Neither.** The app says that there is no arrival time yet.

Readers see a stop and how long ago, never who tapped. Taps are deleted after 90 days. Buses with a driver's GPS use a separate estimate: [VERIFIED_BUS_ETA.md](VERIFIED_BUS_ETA.md).
