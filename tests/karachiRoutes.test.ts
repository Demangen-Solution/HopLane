import test from "node:test";
import assert from "node:assert/strict";
import { karachiRoutes, karachiStops, officialRoutes, unofficialRoutes } from "../src/routes/karachi.ts";
import type { BusRoute } from "../src/routes/karachi.ts";
import { fareText, planTrips } from "../src/routes/planTrips.ts";
import { board, cancel, getOff, readTrip, startTrip } from "../src/routes/trip.ts";
import { findStops } from "../src/voice/stopSearch.ts";

const line = (id: string, stops: string, more: Partial<BusRoute> = {}): BusRoute => ({
  id, code: id, mode: "bus", official: true, kind: "Red bus", fare: { min: 80, max: 120 }, source: "", stops: stops.split(" "), ...more,
});
const names = (trips: ReturnType<typeof planTrips>) => trips.map((t) => t.rides.map((r) => r.id).join("+"));

test("every listed route is complete, unique and says where it came from", () => {
  assert.equal(officialRoutes.length, 19);
  assert.equal(unofficialRoutes.length, 182);
  assert.equal(new Set(karachiRoutes.map((r) => r.id)).size, karachiRoutes.length);
  for (const r of karachiRoutes) {
    assert(r.stops.length >= 2, r.id);
    assert(r.stops.every((s) => s && s === s.trim()), r.id);
    assert(r.stops.every((s, i) => s !== r.stops[i - 1]), r.id);
    assert.match(r.source, /^https?:\/\//, r.id);
    assert(!/demo|sample/i.test(r.code + r.stops.join()), r.id);
  }
  assert(karachiRoutes.every((r) => !/[[\]]/.test(r.code)), "riders see the painted code only");
  assert.match(unofficialRoutes.find((r) => r.id === "bus:4-L [B]")!.note!, /^Lists disagree/);
  assert(unofficialRoutes.filter((r) => r.mode === "chingchi").every((r) => r.fare === null), "no invented chingchi fare");
});
test("a real direct trip works both ways and names the end of the line", () => {
  const [there] = planTrips(officialRoutes, "North Karachi", "Tower");
  assert.deepEqual([there.rides[0].code, there.rides[0].towards, there.stopCount], ["R4", "Keamari", 12]);
  const [back] = planTrips(officialRoutes, "Tower", "North Karachi");
  assert.deepEqual([back.rides[0].code, back.rides[0].towards, back.stopCount], ["R4", "North Karachi", 12]);
  assert.deepEqual(back.rides[0].stops, [...there.rides[0].stops].reverse());
});
test("changes happen only at a stop both routes list, and rides join up", () => {
  for (const [from, to] of [["Tower", "Bahria Town"], ["Landhi", "Numaish"], ["DHA City", "Ziauddin Hospital"], ["Surjani Power House", "Clifton"]]) {
    const trips = planTrips(karachiRoutes, from, to);
    assert(trips.length > 0, `${from} to ${to}`);
    for (const { rides } of trips) {
      assert.equal(rides[0].from, from);
      assert.equal(rides[rides.length - 1].to, to);
      rides.forEach((r, i) => {
        const route = karachiRoutes.find((x) => x.id === r.id)!;
        assert(r.stops.every((s) => route.stops.includes(s)));
        assert.deepEqual([r.stops[0], r.stops[r.stops.length - 1]], [r.from, r.to]);
        if (i) assert.equal(r.from, rides[i - 1].to);
      });
    }
  }
});
test("a second change is offered only when nothing simpler exists", () => {
  const net = [line("1", "A B C"), line("2", "C D"), line("3", "D E"), line("4", "B D")];
  assert.deepEqual(names(planTrips(net, "A", "D")).sort(), ["1+2", "1+4"]);
  assert.deepEqual(names(planTrips(net, "A", "E")).sort(), ["1+2+3", "1+4+3"]);
  assert.deepEqual(planTrips(net, "A", "A"), []);
  assert.deepEqual(planTrips(net, "A", "Nowhere"), []);
});
test("budget, chingchi choice and order are respected; an unknown fare is never a number", () => {
  const net = [
    line("dear", "A B"),
    line("cheap", "A C D B", { fare: { min: 15, max: 55 } }),
    line("rick", "A B", { mode: "chingchi", official: false, fare: null }),
  ];
  assert.deepEqual(names(planTrips(net, "A", "B")), ["dear", "cheap", "rick"]);
  assert.equal(names(planTrips(net, "A", "B", { order: "cheapest" }))[0], "cheap");
  assert.deepEqual(names(planTrips(net, "A", "B", { budget: 50, chingchi: false })), ["cheap"]);
  const rick = planTrips(net, "A", "B").find((t) => t.rides[0].id === "rick")!;
  assert.equal(fareText(rick.fare), "Fare not known");
  assert.equal(fareText({ min: 80, max: 120 }), "Rs 80 to 120");
});
test("a looping route is boarded where the ride is shortest", () => {
  const [trip] = planTrips([line("loop", "A B C D A E")], "A", "E");
  assert.deepEqual(trip.rides[0].stops, ["A", "E"]);
});
test("spoken and typed places reach the real stops", () => {
  const first = (q: string) => findStops(karachiStops, q)[0]?.name;
  assert.equal(first("مجھے نمائش جانا ہے"), "Numaish");
  assert.equal(first("صدر"), "Saddar");
  assert.equal(first("سہراب گوٹھ"), "Sohrab Goth");
  assert.equal(first("mujhe airport jana hai"), "Airport");
  assert.match(first("orangi")!, /^Orangi/);
});
test("a trip moves only by the rider's taps and survives a restart", () => {
  const [plan] = planTrips(officialRoutes, "Tower", "Bahria Town");
  let trip = startTrip(plan);
  assert.equal(getOff(trip), trip, "cannot get off before boarding");
  trip = getOff(board(trip));
  assert.deepEqual([trip.ride, trip.aboard, trip.status], [1, false, "active"]);
  assert.equal(JSON.stringify(readTrip(JSON.stringify(trip))), JSON.stringify(trip));
  trip = getOff(board(trip));
  assert.equal(trip.status, "arrived");
  assert.equal(cancel(trip), trip);
  for (const bad of [null, "", "{", "{}", '{"status":"active"}', JSON.stringify({ ...trip, ride: 9 })]) assert.equal(readTrip(bad), null);
});
