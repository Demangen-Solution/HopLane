import test from "node:test";
import assert from "node:assert/strict";
import { areaGuide, findPlaces, nearStops, sureMatch } from "../src/routes/findPlaces.ts";
import { karachiRoutes, karachiStops } from "../src/routes/karachi.ts";
import { planTrips } from "../src/routes/planTrips.ts";
import { areaRows, placeRows, stopRows } from "../src/routes/places.ts";

test("map data stays inside Karachi and names only listed stops", () => {
  const listed = new Set(karachiStops.map((s) => s.name));
  assert(stopRows.length > 300 && placeRows.length > 1500 && areaRows.length > 800);
  for (const [name] of stopRows) assert(listed.has(name), name);
  for (const [name, lat, lon] of [...stopRows, ...areaRows, ...placeRows.map((p) => p.slice(1) as [string, number, number])])
    assert(name && lat > 24.7 && lat < 25.3 && lon > 66.7 && lon < 67.6, name);
});
test("Lyari, however it is written, opens its mosques, grounds and stops", () => {
  for (const q of ["Lyari", "lyari", "لیاری", "liyari"]) assert.equal(findPlaces(q).areas[0]?.name, "Lyari", q);
  const guide = areaGuide(findPlaces("Lyari").areas[0]);
  assert(guide.stops.length >= 8);
  const kinds = guide.groups.map((g) => g.kind);
  for (const kind of ["Masjid", "Ground", "Market", "Hospital"]) assert(kinds.includes(kind), kind);
  assert(guide.groups.find((g) => g.kind === "Ground")!.places.some((p) => p.name === "Kakri Ground"));
});
test("a place leads to a listed stop close by", () => {
  const [ground] = findPlaces("kakri ground").places;
  const [stop] = nearStops(ground);
  assert.equal(stop.stop, "Kakri Ground");
  assert(stop.metres <= 200);
  assert.deepEqual(nearStops({ lat: 24.75, lon: 66.75 }), [], "nothing is suggested far from every stop");
});
test("Saeed Manzil and Dil Pasand lie between Mobile Market Saddar and Jama Cloth, both ways", () => {
  const [there] = planTrips(karachiRoutes, "Mobile Market Saddar", "Jama Cloth Market");
  const s = there.rides[0].stops;
  assert(s.indexOf("Saeed Manzil") > 0 && s.indexOf("Dil Pasand") === s.indexOf("Saeed Manzil") + 1);
  const [back] = planTrips(karachiRoutes, "Dil Pasand", "Saeed Manzil");
  assert.equal(back.rides[0].stops.length, 2);
});
test("Enter chooses only a name that is clearly meant", () => {
  const enter = (q: string) => sureMatch(findPlaces(q), q);
  for (const [typed, name] of [["tower", "Tower"], [" Saddar ", "Saddar"], ["lee", "Lee Market"], ["bahria town", "Bahria Town"]]) {
    const match = enter(typed);
    assert(match && "stop" in match && match.stop.name === name, typed);
  }
  const area = enter("lyari");
  assert(area && "area" in area && area.area.name === "Lyari", "an area opens instead of choosing a stop");
  for (const unsure of ["north", "s", "", "qwxz", "sadr"]) assert.equal(enter(unsure), null, unsure);
});
