import { test } from "node:test";
import assert from "node:assert/strict";
import { planJourneys, distanceMeters } from "../src/domain/routeEngine.ts";
import type { Stop, Route } from "../src/domain/routeEngine.ts";
const stops: Stop[] = [
  { id: "A", name: "Demo A", lat: 24.8, lon: 67 },
  { id: "B", name: "Demo transfer", lat: 24.8, lon: 67.03 },
  { id: "C", name: "Demo C", lat: 24.8, lon: 67.06 },
];
const routes: Route[] = [
  {
    id: "r1",
    name: "Demo 1",
    direction: "east",
    stopIds: ["A", "B"],
    segmentMinutes: [10],
    farePkr: 50,
    waitMinutes: 5,
  },
  {
    id: "r2",
    name: "Demo 2",
    direction: "east",
    stopIds: ["B", "C"],
    segmentMinutes: [12],
    farePkr: 60,
    waitMinutes: 4,
  },
  {
    id: "direct",
    name: "Demo fast",
    direction: "east",
    stopIds: ["A", "C"],
    segmentMinutes: [15],
    farePkr: 180,
    waitMinutes: 2,
  },
];
const query = { origin: stops[0], destination: stops[2], maxWalkMeters: 100 };
test("cheapest chooses valid two bus transfer", () => {
  const p = planJourneys(stops, routes, {
    ...query,
    preference: "cheapest",
  })[0];
  assert.equal(p.farePkr, 110);
  assert.equal(p.transfers, 1);
  assert.equal(p.minutes, 31);
  assert.deepEqual(
    p.legs.filter((x) => x.kind === "bus").map((x) => x.routeId),
    ["r1", "r2"],
  );
});
test("fastest prefers direct and shows constraint", () => {
  assert.equal(
    planJourneys(stops, routes, { ...query, preference: "fastest" })[0].farePkr,
    180,
  );
  assert.equal(
    planJourneys(stops, routes, {
      ...query,
      preference: "fastest",
      budgetPkr: 150,
    })[0].farePkr,
    110,
  );
});
test("direction matters; no reversed route fabricated", () =>
  assert.deepEqual(
    planJourneys(stops, routes, {
      origin: stops[2],
      destination: stops[0],
      maxWalkMeters: 100,
    }),
    [],
  ));
test("no route within budget/deadline", () => {
  assert.deepEqual(
    planJourneys(stops, routes, { ...query, budgetPkr: 100 }),
    [],
  );
  assert.deepEqual(
    planJourneys(stops, routes, { ...query, maxMinutes: 10 }),
    [],
  );
});
test("invalid coords rejected and distance works", () => {
  assert.throws(() =>
    planJourneys(stops, routes, { ...query, origin: { lat: 100, lon: 0 } }),
  );
  assert.equal(distanceMeters(stops[0], stops[0]), 0);
});
