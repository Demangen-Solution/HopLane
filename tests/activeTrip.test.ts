import test from "node:test";
import assert from "node:assert/strict";
import {
  parseContext,
  freshFix,
  freshSnapshot,
  serverClockOffset,
  freshVehicle,
  canProgress,
  waitingActive,
  type Context,
} from "../src/passenger/activeTrip.ts";
const id = (n: number) =>
  "00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const now = Date.now(),
  time = new Date(now).toISOString();
const fix = { lat: 24.8, lon: 67, accuracy: 8, observedAt: now };
const snapshot: Context = {
  tripId: id(1),
  ownerId: id(2),
  status: "active",
  checkedAt: time,
  legs: [
    { id: id(3), kind: "walk", status: "pending", sequence: 0, label: "Walk" },
  ],
  current: {
    legId: id(3),
    target: { lat: 24.8, lon: 67, name: "Stop" },
    bus: null,
    vehicles: [],
    waiting: null,
  },
  reward: null,
};
test("server context belongs to authenticated owner and requested trip", () => {
  assert.deepEqual(parseContext(snapshot, id(2), id(1)), snapshot);
  assert.equal(parseContext(snapshot, id(4), id(1)), null);
  assert.equal(parseContext(snapshot, id(2), id(4)), null);
  assert.equal(
    parseContext(
      { ...snapshot, current: { ...snapshot.current!, legId: id(4) } },
      id(2),
      id(1),
    ),
    null,
  );
  assert.equal(
    parseContext(
      { ...snapshot, reward: { points: 10, isDemo: true } },
      id(2),
      id(1),
    ),
    null,
  );
});
test("fresh and accurate progress only, not an old or inaccurate sensor fix", () => {
  assert(freshFix(fix, now));
  assert(!freshFix({ ...fix, observedAt: now - 16000 }, now));
  assert(!freshFix({ ...fix, accuracy: 36 }, now));
  assert(!freshFix({ ...fix, lat: NaN }, now));
  assert(freshSnapshot(snapshot, now));
  assert(!freshSnapshot(snapshot, now + 22000));
  assert(canProgress(snapshot, fix, now));
  assert(!canProgress(snapshot, { ...fix, lat: 25 }, now));
});
test("bus boarding precedes auto progress; selected vehicle expires", () => {
  const vehicle = {
    id: id(4),
    label: "Bus",
    position: { lat: 24.8, lon: 67, accuracy: 8, observedAt: time },
  };
  const bus: Context = {
    ...snapshot,
    legs: [{ ...snapshot.legs[0], kind: "bus" }],
    current: {
      ...snapshot.current!,
      bus: { routeName: "Bus", direction: "East", board: "A", alight: "B" },
      vehicles: [vehicle],
      waiting: {
        state: "waiting",
        vehicleId: id(4),
        expiresAt: new Date(now + 4000).toISOString(),
      },
    },
  };
  assert(parseContext(bus, id(2), id(1)));
  assert(waitingActive(bus, now));
  assert(!waitingActive(bus, now + 5000));
  assert(!canProgress(bus, fix, now));
  assert(freshVehicle(vehicle, now));
  assert(!freshVehicle(vehicle, now + 31000));
  const boarded: Context = {
    ...bus,
    legs: [{ ...bus.legs[0], status: "active" }],
    current: {
      ...bus.current!,
      waiting: { ...bus.current!.waiting!, state: "boarded" },
    },
  };
  assert(canProgress(boarded, fix, now));
});
test("terminal reward must be server-provided and not demo", () => {
  const done: Context = {
    ...snapshot,
    status: "completed",
    current: null,
    legs: [{ ...snapshot.legs[0], status: "complete" }],
    reward: { points: 10, isDemo: false },
  };
  assert(parseContext(done, id(2), id(1)));
  assert(
    !parseContext(
      { ...done, reward: { points: 10, isDemo: true } },
      id(2),
      id(1),
    ),
  );
});
test("a wrong phone clock is corrected, an implausibly old response is not", () => {
  const at = (ms: number) => new Date(now + ms).toISOString();
  // Server time inside the request window: clocks agree, no correction.
  assert.equal(serverClockOffset(at(500), now, now + 1000), 0);
  // Phone 10 s behind and 40 s ahead of the server.
  assert.equal(serverClockOffset(at(10500), now, now + 500), 10000);
  assert.equal(serverClockOffset(at(-40000), now, now + 500), -40000);
  assert.equal(serverClockOffset(at(-3600000), now, now + 500), 0);
  const behind = { ...snapshot, checkedAt: at(10000) };
  assert(!freshSnapshot(behind, now));
  assert(canProgress(behind, fix, now, now + 10000));
  assert(!canProgress(behind, fix, now, now + 31000));
});
