import test from "node:test";
import assert from "node:assert/strict";
import { findStops } from "../src/voice/stopSearch.ts";
const stops = [
  "Numaish", "Numaish Chowrangi", "Korangi", "Saddar", "Tower", "Landhi", "Malir Halt", "Sohrab Goth",
  "Quaidabad", "Nazimabad", "Nagan Chowrangi", "Dawood Chowrangi", "Power House", "Airport", "Liaquatabad", "Empress Market",
].map((name) => ({ name }));
const first = (query: string) => findStops(stops, query)[0]?.name;
test("a stop is found however its name is spoken or spelled", () => {
  for (const [query, name] of [
    ["نمائش", "Numaish"], ["مجھے نمائش جانا ہے", "Numaish"], ["نمائش چورنگی", "Numaish Chowrangi"],
    ["صدر", "Saddar"], ["ٹاور", "Tower"], ["لانڈھی", "Landhi"], ["سہراب گوٹھ", "Sohrab Goth"],
    ["قائد آباد", "Quaidabad"], ["ناظم آباد", "Nazimabad"], ["پاور ہاؤس", "Power House"],
    ["ایئرپورٹ", "Airport"], ["لیاقت آباد", "Liaquatabad"], ["ایمپریس مارکیٹ", "Empress Market"],
    ["मुझे नुमाइश जाना है", "Numaish"], ["सदर", "Saddar"],
    ["mujhe sohrab goth jana hai", "Sohrab Goth"], ["Quaid Abad", "Quaidabad"], ["daud chorangi", "Dawood Chowrangi"],
  ]) assert.equal(first(query), name, query);
});
test("typing part of a name still filters as before, and an empty box lists every stop", () => {
  assert.deepEqual(findStops(stops, "numa").map((s) => s.name), ["Numaish", "Numaish Chowrangi"]);
  assert.equal(findStops(stops, " ").length, stops.length);
});
test("a shared word alone, or a request with no place, suggests nothing", () => {
  for (const query of ["چورنگی", "مجھے جانا ہے", "؟"]) assert.deepEqual(findStops(stops, query), [], query);
});
