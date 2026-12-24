import test from "node:test";
import assert from "node:assert/strict";
import { nextSharedStep, sharedTotals } from "../src/sharedTransport/catalogue.ts";
import type { SharedJourney } from "../src/sharedTransport/catalogue.ts";

const route: SharedJourney = {
  id: "r", origin: "A", destination: "D", source: "verified-static",
  legs: [
    { kind: "walk", from: "A", to: "B", metres: 120, minutes: 3 },
    { kind: "ride", mode: "chingchi", from: "B", to: "C", stops: [], farePkr: 40, minutes: 16 },
    { kind: "ride", mode: "shared-rickshaw", from: "C", to: "D", stops: [], farePkr: 60, minutes: 14 },
  ],
};
test("totals add up every leg", () => {
  assert.deepEqual(sharedTotals(route), { farePkr: 100, minutes: 33, walkMetres: 120, transfers: 1 });
});
test("manual steps stop at the end and reject bad progress", () => {
  let step = 0;
  for (let i = 0; i < 8; i++) step = nextSharedStep(step, route);
  assert.equal(step, route.legs.length);
  assert.throws(() => nextSharedStep(-1, route), /Invalid/);
});
