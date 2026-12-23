import { test } from "node:test";
import assert from "node:assert/strict";
import { estimateEta } from "../src/domain/eta.ts";
const now = 100000;
const samples = [
  { at: 90000, distanceAlongMeters: 100, accuracyMeters: 8 },
  { at: 100000, distanceAlongMeters: 150, accuracyMeters: 8 },
];
test("uses route distance and recent speed, adds dwell", () => {
  const e = estimateEta(samples, 1150, now, 2);
  assert.equal(e.status, "live");
  assert.equal(e.remainingMeters, 1000);
  assert.equal(e.estimatedMinutes, 4);
});
test("stale data never presented as live or fake ETA", () => {
  const e = estimateEta(samples, 1150, now + 65000, 0);
  assert.equal(e.status, "stale");
  assert.equal(e.estimatedMinutes, null);
});
test("no GPS and passed stop unavailable", () => {
  assert.equal(estimateEta([], 800, now, 0).status, "unavailable");
  assert.equal(estimateEta(samples, 20, now, 0).status, "unavailable");
});
test("discard poor accuracy", () =>
  assert.equal(
    estimateEta(
      [{ at: now, distanceAlongMeters: 100, accuracyMeters: 100 }],
      200,
      now,
      0,
    ).status,
    "unavailable",
  ));
