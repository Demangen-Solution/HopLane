import { test } from "node:test";
import assert from "node:assert/strict";
import {
  startJourney,
  applyFix,
  boardJourney,
  cancelJourney,
} from "../src/domain/journey.ts";
const steps = [
  {
    id: "a",
    kind: "walk" as const,
    target: { lat: 24.8, lon: 67 },
    label: "stop",
  },
  {
    id: "b",
    kind: "bus" as const,
    target: { lat: 24.8, lon: 67.01 },
    label: "destination",
  },
];
test("requires fresh separated samples, then explicit bus boarding", () => {
  let j = startJourney("t", steps, 0);
  j = applyFix(j, { ...steps[0].target, accuracy: 5, at: 10000 }, 10000);
  assert.equal(j.index, 0);
  j = applyFix(j, { ...steps[0].target, accuracy: 5, at: 12000 }, 12000);
  assert.equal(j.index, 1);
  j = applyFix(j, { ...steps[1].target, accuracy: 5, at: 14000 }, 14000);
  assert.equal(j.index, 1);
  j = boardJourney(j, 15000);
  j = applyFix(j, { ...steps[1].target, accuracy: 5, at: 16000 }, 16000);
  j = applyFix(j, { ...steps[1].target, accuracy: 5, at: 18000 }, 18000);
  assert.equal(j.status, "completed");
});
test("stale, inaccurate and duplicate fixes cannot mark arrival", () => {
  let j = startJourney("t", steps, 0);
  j = applyFix(j, { ...steps[0].target, accuracy: 50, at: 10000 }, 10000);
  assert.equal(j.arrivalSamples, 0);
  j = applyFix(j, { ...steps[0].target, accuracy: 5, at: 10000 }, 30000);
  assert.equal(j.arrivalSamples, 0);
  j = applyFix(j, { ...steps[0].target, accuracy: 5, at: 30000 }, 30000);
  j = applyFix(j, { ...steps[0].target, accuracy: 5, at: 30000 }, 30000);
  assert.equal(j.index, 0);
});
test("cancelled trip stays cancelled", () => {
  let j = cancelJourney(startJourney("t", steps, 0), 1000);
  j = applyFix(j, { ...steps[0].target, accuracy: 5, at: 12000 }, 12000);
  assert.equal(j.status, "cancelled");
});
