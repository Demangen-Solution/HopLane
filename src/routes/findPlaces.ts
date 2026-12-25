import { karachiStops } from "./karachi.ts";
import type { RouteStop } from "./karachi.ts";
import { areaRows, placeRows, stopRows } from "./places.ts";
import { findStops } from "../voice/stopSearch.ts";
/** Straight-line distance on the map; walking is longer. */
export type NearStop = { stop: string; metres: number };
export type Area = { name: string; lat: number; lon: number; reach: number };
export type Place = { kind: string; name: string; lat: number; lon: number };
const areas: Area[] = areaRows.map(([name, lat, lon, reach]) => ({ name, lat, lon, reach }));
const places: Place[] = placeRows.map(([kind, name, lat, lon]) => ({ kind, name, lat, lon }));
const farthestWalk = 2000;
// One degree in Karachi is about 111 km north to south and 101 km east to west.
const metres = (aLat: number, aLon: number, bLat: number, bLon: number) => Math.hypot((aLat - bLat) * 111000, (aLon - bLon) * 100800);
/** Listed stops near a point, closest first, rounded because map positions are approximate. */
export function nearStops(at: { lat: number; lon: number }, within = farthestWalk): NearStop[] {
  return stopRows
    .map(([stop, lat, lon]) => ({ stop, metres: metres(at.lat, at.lon, lat, lon) }))
    .filter((s) => s.metres <= within)
    .sort((a, b) => a.metres - b.metres)
    .map((s) => ({ stop: s.stop, metres: Math.max(50, Math.round(s.metres / 50) * 50) }));
}
export type AreaGuide = { stops: NearStop[]; groups: { kind: string; places: Place[] }[] };
/** What a person finds in an area: the listed stops, then its places by kind. */
export function areaGuide(area: Area): AreaGuide {
  const inside = places
    .map((p) => ({ p, d: metres(area.lat, area.lon, p.lat, p.lon) }))
    .filter((x) => x.d <= area.reach)
    .sort((a, b) => a.d - b.d);
  const groups = new Map<string, Place[]>();
  for (const { p } of inside) groups.set(p.kind, [...(groups.get(p.kind) ?? []), p]);
  return { stops: nearStops(area, Math.max(area.reach, 1000)), groups: kinds.filter((k) => groups.has(k)).map((kind) => ({ kind, places: groups.get(kind)! })) };
}
// Places people name when they give directions come first.
const kinds = ["Masjid", "Ground", "Market", "Hospital", "Park", "Imambargah", "Mazar", "Bus stop", "University or college", "Railway station", "Beach", "Museum", "Church", "Mandir", "Graveyard"];
export type PlaceHits = { stops: RouteStop[]; areas: Area[]; places: Place[] };
export type Match = { stop: RouteStop } | { area: Area } | { place: Place };
/** What the Enter key may choose: the exact name, or the only name that starts with the
 * typed text. Anything less certain stays with the person, so no wrong stop slips in. */
export function sureMatch({ stops, areas, places }: PlaceHits, query: string): Match | null {
  const typed = query.trim().toLowerCase();
  if (typed.length < 2) return null;
  const all: { name: string; match: Match }[] = [
    ...stops.map((stop) => ({ name: stop.name, match: { stop } })),
    ...areas.map((area) => ({ name: area.name, match: { area } })),
    ...places.map((place) => ({ name: place.name, match: { place } })),
  ];
  const exact = all.find((x) => x.name.toLowerCase() === typed);
  if (exact) return exact.match;
  const starts = all.filter((x) => x.name.toLowerCase().startsWith(typed));
  return starts.length === 1 || ("stop" in (starts[0]?.match ?? {}) && !("stop" in starts[1].match)) ? starts[0].match : null;
}
export function findPlaces(query: string): PlaceHits {
  return { stops: findStops(karachiStops, query), areas: findStops(areas, query), places: findStops(places, query) };
}
