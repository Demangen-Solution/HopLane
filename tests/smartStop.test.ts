import { test } from "node:test";
import assert from "node:assert/strict";
import {
  upsertWaiting,
  waitingCount,
  confirmBoarding,
  cancelWait,
} from "../src/domain/smartStop.ts";
import type { WaitIntent, Vehicle } from "../src/domain/smartStop.ts";
const now = 10000;
const base: WaitIntent = {
  id: "w1",
  passengerId: "p1",
  legId: "l1",
  routeId: "r",
  stopId: "s",
  direction: "east",
  vehicleId: null,
  expiresAt: now + 60000,
  state: "waiting",
};
const bus: Vehicle = {
  id: "b1",
  routeId: "r",
  direction: "east",
  upcomingStopIds: ["s"],
  verified: true,
  fresh: true,
};
const other = { ...bus, id: "b2" };
test("any matching bus sees aggregate and boarding clears all", () => {
  let list = upsertWaiting([], base, now);
  assert.equal(waitingCount(list, bus, "s", now), 1);
  assert.equal(waitingCount(list, other, "s", now), 1);
  list = confirmBoarding(list, "p1", "l1", bus, now);
  assert.equal(waitingCount(list, bus, "s", now), 0);
  assert.equal(waitingCount(list, other, "s", now), 0);
  assert.deepEqual(confirmBoarding(list, "p1", "l1", bus, now), list);
});
test("specific bus, direction, route, stop stay scoped", () => {
  const list = upsertWaiting([], { ...base, vehicleId: "b1" }, now);
  assert.equal(waitingCount(list, bus, "s", now), 1);
  assert.equal(waitingCount(list, other, "s", now), 0);
  assert.equal(waitingCount(list, { ...bus, direction: "west" }, "s", now), 0);
  assert.equal(waitingCount(list, { ...bus, routeId: "x" }, "s", now), 0);
  assert.equal(waitingCount(list, bus, "z", now), 0);
  assert.throws(() => confirmBoarding(list, "p1", "l1", other, now));
});
test("retries no double count and count increments with second passenger", () => {
  let list = upsertWaiting([], base, now);
  list = upsertWaiting(list, { ...base, id: "w_retry" }, now);
  assert.equal(waitingCount(list, bus, "s", now), 1);
  list = upsertWaiting(
    list,
    { ...base, id: "w2", passengerId: "p2", legId: "l2" },
    now,
  );
  assert.equal(waitingCount(list, bus, "s", now), 2);
});
test("expired/cancelled/offline and unverified never count", () => {
  const list = [base];
  assert.equal(waitingCount(list, bus, "s", base.expiresAt), 0);
  assert.equal(waitingCount(cancelWait(list, "p1", "l1"), bus, "s", now), 0);
  assert.equal(waitingCount(list, { ...bus, fresh: false }, "s", now), 0);
  assert.equal(waitingCount(list, { ...bus, verified: false }, "s", now), 0);
});

test("boarding rejects a same-route vehicle that cannot serve the waiting stop", () => {
  const list = upsertWaiting([], base, now);
  assert.throws(() => confirmBoarding(list, "p1", "l1", {...bus, upcomingStopIds: ["other"]}, now), /Wrong bus/);
});
