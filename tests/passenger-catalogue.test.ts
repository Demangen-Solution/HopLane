import { test } from "node:test";
import assert from "node:assert/strict";
import {
  criteriaFor,
  currentSelection,
  parseCatalogue,
  parseTripId,
  planCatalogue,
  startArgs,
  tripRejection,
} from "../src/catalogue/planner.ts";
const uid = (i: number) =>
  `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
const now = Date.now();
const raw = {
  fetchedAt: new Date(now).toISOString(),
  validUntil: new Date(now + 120000).toISOString(),
  stops: [
    { id: uid(1), name: "Synthetic test stop 1", lat: 24.8, lon: 67 },
    { id: uid(2), name: "Synthetic test stop 2", lat: 24.8, lon: 67.03 },
  ],
  routes: [
    {
      id: uid(3),
      name: "Synthetic route",
      direction: "east",
      stopIds: [uid(1), uid(2)],
      segmentMinutes: [10],
      farePkr: 50,
      fareIsEstimate: true,
      waitMinutes: 5,
    },
  ],
};
const c = criteriaFor(raw.stops[0], raw.stops[1], "150", "60", "balanced");
test("verified catalogue shape yields constrained bus trip and actual RPC payload", () => {
  const catalogue = parseCatalogue(raw, now);
  const [p] = planCatalogue(catalogue, c);
  assert.equal(p.farePkr, 50);
  const args = startArgs(p, c, now);
  assert.deepEqual(
    args.p_legs.filter((l) => l.kind === "bus"),
    [
      {
        kind: "bus",
        route_id: uid(3),
        boarding_stop: uid(1),
        alighting_stop: uid(2),
      },
    ],
  );
  assert.equal(args.p_arrival_by, new Date(now + 3600000).toISOString());
  assert.equal(parseTripId(uid(4)), uid(4));
});
test("empty, stale, malformed and incomplete catalogue fail safely", () => {
  assert.equal(
    parseCatalogue({ ...raw, routes: [], stops: [], validUntil: null }, now)
      .routes.length,
    0,
  );
  assert.throws(() => parseCatalogue(raw, now + 180000));
  assert.throws(() => parseCatalogue({ ...raw, stops: [] }, now));
  assert.throws(() =>
    parseCatalogue(
      { ...raw, routes: [{ ...raw.routes[0], farePkr: null }] },
      now,
    ),
  );
  assert.throws(() => parseTripId(null));
});
test("budget/time/direction constraints and revalidation", () => {
  const a = parseCatalogue(raw, now),
    [p] = planCatalogue(a, c);
  assert.deepEqual(planCatalogue(a, { ...c, budgetPkr: 49 }), []);
  assert.deepEqual(planCatalogue(a, { ...c, maxMinutes: 14 }), []);
  assert.deepEqual(
    planCatalogue(a, { ...c, origin: c.destination, destination: c.origin }),
    [],
  );
  assert.throws(() =>
    currentSelection(
      p,
      parseCatalogue(
        { ...raw, routes: [{ ...raw.routes[0], farePkr: 55 }] },
        now,
      ),
      c,
    ),
  );
  assert.throws(() =>
    criteriaFor(c.origin, c.destination, "1e3", "20", "balanced"),
  );
});
test("only a definite server rejection allows a retry; unknown outcomes stay locked", () => {
  assert.match(
    tripRejection(400, "active trip exists; resume or cancel it first") ?? "",
    /Resume active trip/,
  );
  assert.match(tripRejection(400, "trip exceeds budget") ?? "", /budget/);
  assert.match(tripRejection(403, undefined) ?? "", /not created/);
  for (const status of [0, 200, 408, 500, 502, 503, 504])
    assert.equal(tripRejection(status, "active trip exists"), null);
});
