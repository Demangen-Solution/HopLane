import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planJourneys,
  distanceMeters,
  RouteSearchLimitError,
} from "../src/domain/routeEngine.ts";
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

test("20 dense synthetic lines return valid ranked route options under three seconds", () => {
  const denseStops = Array.from({ length: 40 }, (_, i) => ({
    id: `S${i}`,
    name: `Stop ${i}`,
    lat: 24.8,
    lon: 67 + i * 0.004,
  }));
  const denseRoutes = Array.from({ length: 20 }, (_, i) => ({
    id: `D${i}`,
    name: `Line ${i}`,
    direction: "east",
    stopIds: denseStops.slice(i, i + 20).map((s) => s.id),
    segmentMinutes: Array(19).fill(2),
    farePkr: 30,
    waitMinutes: 5,
  }));
  const started = performance.now();
  const actual = planJourneys(denseStops, denseRoutes, {
    origin: denseStops[0],
    destination: denseStops[30],
    budgetPkr: 100,
    maxMinutes: 100,
    maxWalkMeters: 600,
    maxTransfers: 2,
    preference: "balanced",
  });
  const elapsed = performance.now() - started;
  assert.equal(actual.length, 8);
  for (const p of actual) {
    assert.ok(p.farePkr <= 100 && p.minutes <= 100 && p.transfers <= 2);
    assert.ok(p.legs.every((l) => l.kind !== "walk" || l.meters <= 600));
    const buses = p.legs.filter((l) => l.kind === "bus");
    assert.equal(new Set(buses.map((l) => l.routeId)).size, buses.length);
    for (const leg of buses) {
      const route = denseRoutes.find((r) => r.id === leg.routeId)!;
      assert.ok(route.stopIds.indexOf(leg.board) >= 0);
      assert.ok(
        route.stopIds.indexOf(leg.alight) > route.stopIds.indexOf(leg.board),
      );
    }
  }
  assert.ok(elapsed < 3000, `dense fixture took ${elapsed.toFixed(1)} ms`);
  console.log(
    `Dense 20-line fixture: ${elapsed.toFixed(1)} ms, ${actual.length} valid options`,
  );
});

test("required two transfers, hard constraints, and forward order", () => {
  const via = Array.from({ length: 4 }, (_, i) => ({
    id: String(i),
    name: String(i),
    lat: 24.8,
    lon: 67 + i * 0.03,
  }));
  const chain = Array.from(
    { length: 3 },
    (_, i): Route => ({
      id: `r${i}`,
      name: `Route ${i}`,
      direction: "east",
      stopIds: [via[i].id, via[i + 1].id],
      segmentMinutes: [8],
      farePkr: 30,
      waitMinutes: 2,
    }),
  );
  const q = {
    origin: via[0],
    destination: via[3],
    maxWalkMeters: 20,
    budgetPkr: 90,
    maxMinutes: 30,
  };
  assert.deepEqual(planJourneys(via, chain, { ...q, maxTransfers: 1 }), []);
  const plans = planJourneys(via, chain, { ...q, maxTransfers: 2 });
  assert.equal(plans.length, 1);
  assert.equal(plans[0].transfers, 2);
  assert.equal(plans[0].farePkr, 90);
  assert.equal(plans[0].minutes, 30);
  assert.deepEqual(
    plans[0].legs.filter((l) => l.kind === "bus").map((l) => l.routeId),
    ["r0", "r1", "r2"],
  );
  assert.deepEqual(planJourneys(via, chain, { ...q, budgetPkr: 89 }), []);
  assert.deepEqual(planJourneys(via, chain, { ...q, maxMinutes: 29 }), []);
});

test("ranked bounded search agrees with exhaustive small-network oracle", () => {
  // Fixed spacings and generated patterns exercise direction, overlapping
  // boarding walks, transfers, zero fare, deadlines and ranking trade-offs.
  const points = Array.from({ length: 5 }, (_, i) => ({
    id: String(i),
    name: String(i),
    lat: 24.8,
    lon: 67 + i * 0.0035,
  }));
  type Rank = {
    time: number;
    fare: number;
    walking: number;
    transfers: number;
  };
  const prefs = ["cheapest", "fastest", "balanced"] as const;
  const dist = (a: Stop, b: Stop) => Math.round(distanceMeters(a, b) * 1.25);
  let seed = 13217;
  const random = (n: number) => {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed % n;
  };
  for (let iteration = 0; iteration < 12; iteration++) {
    const pattern = Array.from({ length: 5 }, (_, i): Route => {
      const reverse = random(2) === 0;
      const start = random(3);
      const selected = points.slice(start, start + 3).map((p) => p.id);
      return {
        id: `r${i}`,
        name: `Pattern ${i}`,
        direction: reverse ? "west" : "east",
        stopIds: reverse ? selected.reverse() : selected,
        segmentMinutes: [random(7) + 1, random(7) + 1],
        farePkr: random(6) * 10,
        waitMinutes: random(4),
      };
    });
    const from = points[random(points.length)];
    const to = points[random(points.length)];
    const q = {
      origin: from,
      destination: to,
      maxWalkMeters: 500,
      maxTransfers: 2,
      budgetPkr: random(10) * 10,
      maxMinutes: random(45) + 10,
    };
    const exhaustive = new Map<string, Rank>();
    const visit = (
      at: Stop,
      legs: string[][],
      used: Set<string>,
      rank: Rank,
    ) => {
      if (legs.length > 0 && dist(at, to) <= q.maxWalkMeters) {
        const walking = dist(at, to);
        const final = {
          ...rank,
          time: rank.time + Math.ceil(walking / 70),
          walking: rank.walking + walking,
        };
        if (final.time <= q.maxMinutes)
          exhaustive.set(JSON.stringify(legs), final);
      }
      if (legs.length > q.maxTransfers) return;
      for (const r of pattern) {
        if (used.has(r.id) || rank.fare + r.farePkr > q.budgetPkr) continue;
        for (let i = 0; i < r.stopIds.length - 1; i++) {
          const b = points.find((p) => p.id === r.stopIds[i])!;
          const walking = dist(at, b);
          if (walking > q.maxWalkMeters) continue;
          let minutes = r.waitMinutes;
          for (let j = i + 1; j < r.stopIds.length; j++) {
            minutes += r.segmentMinutes[j - 1];
            const time = rank.time + Math.ceil(walking / 70) + minutes;
            if (time > q.maxMinutes) continue;
            visit(
              points.find((p) => p.id === r.stopIds[j])!,
              [...legs, [r.id, b.id, r.stopIds[j]]],
              new Set([...used, r.id]),
              {
                time,
                fare: rank.fare + r.farePkr,
                walking: rank.walking + walking,
                transfers: legs.length,
              },
            );
          }
        }
      }
    };
    visit(from, [], new Set(), { time: 0, fare: 0, walking: 0, transfers: 0 });
    for (const preference of prefs) {
      const score = (r: Rank) =>
        preference === "fastest"
          ? [r.time, r.fare, r.walking]
          : preference === "cheapest"
            ? [r.fare, r.time, r.walking]
            : [r.time + r.fare / 8 + r.walking / 250 + r.transfers * 8];
      const compareRanks = (a: Rank, b: Rank) =>
        score(a).reduce((cmp, n, i) => cmp || n - score(b)[i], 0);
      const expected = [...exhaustive.values()]
        .sort(compareRanks)
        .slice(0, 8)
        .map(score);
      const actual = planJourneys(points, pattern, { ...q, preference });
      assert.deepEqual(
        actual.map((p) =>
          score({
            time: p.minutes,
            fare: p.farePkr,
            walking: p.walkingMeters,
            transfers: p.transfers,
          }),
        ),
        expected,
      );
    }
  }
});

test("pathological catalogue exhaustion is explicit, not an empty or partial plan", () => {
  const crowded = Array.from({ length: 450 }, (_, i) => ({
    id: String(i),
    name: String(i),
    lat: 24.8,
    lon: 67,
  }));
  const tooDense: Route = {
    id: "dense",
    name: "Synthetic dense route",
    direction: "east",
    stopIds: crowded.map((s) => s.id),
    segmentMinutes: Array(449).fill(1),
    farePkr: 0,
    waitMinutes: 0,
  };
  assert.throws(
    () =>
      planJourneys(crowded, [tooDense], {
        origin: crowded[0],
        destination: crowded[449],
        maxWalkMeters: 0,
      }),
    (error) =>
      error instanceof RouteSearchLimitError &&
      error.code === "ROUTE_SEARCH_LIMIT" &&
      /narrow the area/.test(error.message),
  );
});
