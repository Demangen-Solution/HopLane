import test from "node:test";
import assert from "node:assert/strict";
import {
  estimateBusEta,
  parseEtaContext,
  type EtaContext,
  type EtaPosition,
} from "../src/passenger/busEta.ts";
const id = (n: number) =>
  "00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const now = Date.now(),
  time = new Date(now).toISOString();
const stop = (
  n: number,
  lon: number,
  minutesFromPrevious: number,
  lat = 24.8,
) => ({ id: id(n), sequence: n, lat, lon, minutesFromPrevious });
const sample: EtaPosition = {
  vehicleId: id(9),
  lat: 24.8,
  lon: 67.005,
  accuracy: 10,
  speedMps: 8,
  heading: 90,
  observedAt: time,
};
const c: EtaContext = {
  ownerId: id(10),
  tripId: id(11),
  legId: id(12),
  targetStopId: id(3),
  checkedAt: time,
  stops: [
    stop(1, 67, 0),
    stop(2, 67.01, 4),
    stop(3, 67.02, 5),
    stop(4, 67.03, 4),
  ],
  vehicles: [sample],
};
const withSample = (p: Partial<EtaPosition>) => ({
  ...c,
  vehicles: [{ ...sample, ...p }],
});
test("approaching route gives conservative verified stop timing estimate", () => {
  assert(parseEtaContext(c, id(10), id(11), id(12)));
  const eta = estimateBusEta(c, id(9), now);
  assert(eta);
  assert(eta.minutes >= 7 && eta.minutes <= 8);
  assert.equal(eta.lastUpdatedAt, time);
  assert(eta.remainingApproxMeters > 1400);
  assert.equal(estimateBusEta(c, id(8), now), null);
});
test("wrong owner, leg or malformed payload discarded", () => {
  assert.equal(parseEtaContext(c, id(2), id(11), id(12)), null);
  assert.equal(parseEtaContext(c, id(10), id(11), id(4)), null);
  assert.equal(
    parseEtaContext(
      { ...c, stops: [c.stops[0], { ...c.stops[1], minutesFromPrevious: 0 }] },
      id(10),
      id(11),
      id(12),
    ),
    null,
  );
});
test("stale snapshot or position, no measured speed or heading, stationary or reverse", () => {
  assert.equal(
    estimateBusEta(
      { ...c, checkedAt: new Date(now - 21000).toISOString() },
      id(9),
      now,
    ),
    null,
  );
  for (const p of [
    { observedAt: new Date(now - 31000).toISOString() },
    { speedMps: null },
    { speedMps: 0 },
    { heading: null },
    { heading: 270 },
    { accuracy: 60 },
  ])
    assert.equal(estimateBusEta(withSample(p), id(9), now), null);
});
test("past stop, off route, before route, already at stop and overlapping chords are uncertain", () => {
  for (const p of [
    { lon: 67.025 },
    { lat: 24.801 },
    { lon: 66.9999 },
    { lon: 67.02 },
  ])
    assert.equal(estimateBusEta(withSample(p), id(9), now), null);
  const crossing = {
    ...c,
    stops: [
      stop(1, 67, 0),
      stop(2, 67.01, 4),
      stop(3, 67.02, 5),
      stop(4, 67, 4),
    ],
  };
  assert.equal(estimateBusEta(crossing, id(9), now), null);
});

test("unbounded vehicle responses fail closed", () => {
  const oversized = {
    ...c,
    vehicles: Array.from({ length: 101 }, (_, i) => ({
      ...sample,
      vehicleId: id(i + 100),
    })),
  };
  assert.equal(parseEtaContext(oversized, id(10), id(11), id(12)), null);
});
