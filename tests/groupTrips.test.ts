import test from "node:test";
import assert from "node:assert/strict";
import { groupStops, groupTitle, groupTrips, otherBuses } from "../src/routes/groupTrips.ts";
import { exampleTrips } from "../src/routes/exampleTrips.ts";
import { karachiRoutes } from "../src/routes/karachi.ts";
import { planTrips } from "../src/routes/planTrips.ts";

const search = (from: string, to: string) => planTrips(karachiRoutes, from, to, { limit: 60 });

test("Lee Market to Saddar shows one card for the buses that change to Mashriq", () => {
  const groups = groupTrips(search("Lee Market", "Saddar"));
  const titles = groups.map(groupTitle);
  assert.equal(titles[0], "H", "the direct bus stays first");
  assert.equal(titles.filter((t) => t === "51 / 51-A / 55, then Mashriq").length, 1);
  const card = groups[titles.indexOf("51 / 51-A / 55, then Mashriq")];
  assert.deepEqual(otherBuses(card, 0).map((r) => r.code), ["51-A", "55"]);
  assert.deepEqual(otherBuses(card, 1), []);
  assert.equal(groupStops(card), "2 to 3 stops", "lists give these buses more than one path");
});
test("a card only ever offers combinations the planner found", () => {
  for (const [from, to] of [["Lee Market", "Saddar"], ["Tower", "Bahria Town"], ["Sohrab Goth", "Saddar"], ["Clifton", "Saddar"]]) {
    const trips = search(from, to), groups = groupTrips(trips);
    assert.equal(groups.reduce((n, g) => n + g.trips.length, 0), trips.length, "no trip is lost");
    for (const g of groups) {
      assert.equal(new Set(g.trips.map((t) => t.rides.map((r) => r.code).join("|"))).size, g.codes.reduce((n, c) => n * c.length, 1));
      for (const t of g.trips) assert.deepEqual(t.fare, g.best.fare);
    }
  }
});
test("every example trip has results, also with buses only", () => {
  assert.equal(exampleTrips.length, 3);
  for (const { from, to } of exampleTrips)
    for (const chingchi of [true, false]) assert(planTrips(karachiRoutes, from, to, { chingchi }).length > 0, `${from} to ${to}`);
});
