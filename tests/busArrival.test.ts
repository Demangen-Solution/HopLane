import assert from "node:assert/strict";
import test from "node:test";
import { busComing, inDirection, readTimes, timesText } from "../src/routes/busArrival.ts";
import { karachiRoutes } from "../src/routes/karachi.ts";
import { stopRows } from "../src/routes/places.ts";

const w11 = karachiRoutes.find((r) => r.id === "bus:W-11")!;
const down = inDirection(w11, w11.stops.at(-1)!);
test("a boarding up the line gives a range that shrinks as time passes", () => {
  const now = busComing(down, "Tower", [{ stop: "Numaish", seconds: 0 }])!;
  const later = busComing(down, "Tower", [{ stop: "Numaish", seconds: 300 }])!;
  assert.equal(now.from, "Numaish");
  assert.ok(now.low > 0 && now.low < now.high && now.high <= 60, JSON.stringify(now));
  assert.equal(later.high, now.high - 5);
});
test("a bus that passed, stands here, or runs the other way isn't coming", () => {
  assert.equal(busComing(down, "Numaish", [{ stop: "Tower", seconds: 60 }]), null);
  assert.equal(busComing(down, "Tower", [{ stop: "Tower", seconds: 0 }]), null);
  assert.equal(busComing(down, "Tower", [{ stop: "Numaish", seconds: 5000 }]), null);
  const up = inDirection(w11, w11.stops[0]);
  assert.equal(up[0], w11.stops.at(-1));
  assert.ok(busComing(up, "Numaish", [{ stop: "Tower", seconds: 60 }]));
});
test("the nearest bus wins, and unknown places give no guess", () => {
  const near = busComing(down, "Tower", [{ stop: "Numaish", seconds: 0 }, { stop: "Dil Pasand", seconds: 0 }]);
  assert.equal(near?.from, "Dil Pasand");
  const known = new Set(stopRows.map((r) => r[0]));
  const lost = down.find((s) => !known.has(s));
  if (lost) assert.equal(busComing(down, "Tower", [{ stop: lost, seconds: 0 }]), null);
  assert.equal(busComing(down, "Tower", [{ stop: "Nowhere", seconds: 0 }]), null);
});
test("no route throws and every range is sane", () => {
  for (const r of karachiRoutes) for (const end of [r.stops[0], r.stops.at(-1)!]) {
    const stops = inDirection(r, end);
    for (const stop of stops) {
      const c = busComing(stops, stop, stops.map((s) => ({ stop: s, seconds: 120 })));
      if (c) assert.ok(c.low >= 0 && c.low <= c.high && c.high >= 1 && c.high <= 60, r.id);
    }
  }
});
test("words say what is an estimate and what isn't known", () => {
  const wait = { low: 5, high: 15, riders: 4, near: true };
  assert.match(timesText("W-11", { wait: null, seen: [] }, null).title, /No arrival time for W-11 yet/);
  assert.equal(timesText("W-11", { wait, seen: [] }, null).title, "Riders usually wait 5 to 15 minutes for W-11");
  const soon = timesText("W-11", { wait, seen: [] }, { low: 0, high: 1, from: "Numaish", ago: 0 });
  assert.equal(soon.title, "W-11 could come any time in the next 1 minute");
  assert.match(soon.note, /^Estimate: a rider got on at Numaish just now\./);
});
test("answers of another shape are refused", () => {
  assert.ok(readTimes({ wait: null, seen: [{ stop: "Tower", seconds: 5 }] }));
  for (const bad of [null, {}, { wait: null, seen: [{ stop: 1, seconds: 5 }] }, { wait: { low: 1 }, seen: [] }, { seen: [] }]) assert.equal(readTimes(bad), null);
});
