import test from "node:test";
import assert from "node:assert/strict";
import { demoVehicle } from "../src/demo/vehicle.ts";
import { startJourney, cancelJourney } from "../src/domain/journey.ts";
import type { Plan } from "../src/domain/routeEngine.ts";

const plan: Plan = {
  legs: [{kind: "bus", routeId: "fake", routeName: "Demo", direction: "east", board: "A", alight: "B", farePkr: 5, minutes: 10}],
  farePkr: 5, minutes: 10, walkingMeters: 0, transfers: 0,
};
test("cancelled or completed demo journey cannot expose an upcoming bus", () => {
  const journey = startJourney("demo", [{id: "leg", kind: "bus", target: {lat: 1, lon: 2}, label: "Ride"}], 10);
  assert.equal(demoVehicle(journey, plan, true)?.id, "fake-1");
  assert.equal(demoVehicle(cancelJourney(journey, 11), plan, true), null);
  assert.equal(demoVehicle({...journey, status: "completed"}, plan, true), null);
  assert.equal(demoVehicle(journey, plan, false)?.fresh, false);
});
