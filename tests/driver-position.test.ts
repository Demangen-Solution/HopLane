import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isFresh,
  latestFresh,
  shiftActive,
  rpcPayload,
  type Position,
} from "../src/tracking/position.ts";
const now = 100000;
const fix: Position = {
  lat: 24.8,
  lon: 67,
  accuracy: 8,
  speed: 3,
  heading: 90,
  observedAt: now - 500,
};
test("position accuracy and freshness guard", () => {
  assert.equal(isFresh(fix, now), true);
  assert.equal(isFresh({ ...fix, accuracy: 61 }, now), false);
  assert.equal(isFresh({ ...fix, observedAt: now - 60001 }, now), false);
  assert.equal(isFresh({ ...fix, observedAt: now + 5001 }, now), false);
  assert.equal(isFresh({ ...fix, lat: 99 }, now), false);
});
test("offline reconnect sends only newest fresh observation", () => {
  assert.equal(
    latestFresh(
      [
        { ...fix, observedAt: now - 61000 },
        fix,
        { ...fix, observedAt: now - 100 },
      ],
      now,
    )?.observedAt,
    now - 100,
  );
  assert.equal(latestFresh([fix], now + 61000), null);
});
test("invalid sensor speed and heading omitted", () => {
  const p = latestFresh([{ ...fix, speed: -1, heading: 400 }], now);
  assert.equal(p?.speed, null);
  assert.equal(p?.heading, null);
  assert.equal(rpcPayload("shift", p!).p_shift, "shift");
});
test("expired and invalid shift denied", () => {
  assert.equal(shiftActive({ id: "s", expiresAt: now + 1 }, now), true);
  assert.equal(shiftActive({ id: "s", expiresAt: now }, now), false);
  assert.equal(shiftActive({ id: "", expiresAt: now + 1 }, now), false);
});
