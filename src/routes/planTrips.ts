import type { BusRoute, Fare } from "./karachi.ts";
export type Ride = Pick<BusRoute, "id" | "code" | "mode" | "official" | "kind" | "fare" | "note"> & {
  from: string;
  to: string;
  /** The end of the line this bus is heading for: what a rider asks the conductor. */
  towards: string;
  /** Every stop from boarding to getting off, both included. */
  stops: string[];
};
/** The fare is null as soon as one ride's fare is unknown. */
export type BusTrip = { rides: Ride[]; stopCount: number; fare: Fare | null };
export type Order = "cheapest" | "fastest" | "balanced";

function places(route: BusRoute, stop: string) {
  return route.stops.flatMap((name, i) => (name === stop ? [i] : []));
}
/** Lists give one direction; buses are taken to return by the same stops. */
function ride(route: BusRoute, from: string, to: string): Ride | null {
  // A route that loops passes a stop twice: board where the ride is shortest.
  let near: [number, number] | null = null;
  for (const a of places(route, from)) for (const b of places(route, to))
    if (a !== b && (!near || Math.abs(a - b) < Math.abs(near[0] - near[1]))) near = [a, b];
  if (!near) return null;
  const [a, b] = near, forward = a < b;
  const stops = route.stops.slice(Math.min(a, b), Math.max(a, b) + 1);
  if (!forward) stops.reverse();
  const { id, code, mode, official, kind, fare, note } = route;
  return { id, code, mode, official, kind, fare, note, from, to, stops, towards: route.stops[forward ? route.stops.length - 1 : 0] };
}
function join(rides: Ride[]): BusTrip {
  let fare: Fare | null = { min: 0, max: 0 };
  for (const r of rides) fare = fare && r.fare && { min: fare.min + r.fare.min, max: fare.max + r.fare.max };
  return { rides, stopCount: rides.reduce((sum, r) => sum + r.stops.length - 1, 0), fare };
}
const compare = (a: number[], b: number[]) => {
  const i = a.findIndex((v, n) => v !== b[n]);
  return i < 0 ? 0 : a[i] - b[i];
};
const unknownFare = 1e6;
const cost = (t: BusTrip) => (t.fare ? t.fare.min + t.fare.max : unknownFare);
const guesses = (t: BusTrip) => t.rides.filter((r) => !r.official).length;
const ranks: Record<Order, (t: BusTrip) => number[]> = {
  cheapest: (t) => [cost(t), t.rides.length, guesses(t), t.stopCount],
  fastest: (t) => [t.stopCount, t.rides.length, guesses(t), cost(t)],
  balanced: (t) => [t.rides.length, guesses(t), t.stopCount, cost(t)],
};

/** Trips between two listed stops with at most two changes. Changes happen only at a stop
 * both routes list. Travel time is unknown, so the number of stops stands in for it. */
export function planTrips(
  routes: BusRoute[], from: string, to: string,
  { budget = Infinity, order = "balanced", chingchi = true, limit = 5 }: { budget?: number; order?: Order; chingchi?: boolean; limit?: number } = {},
): BusTrip[] {
  if (from === to) return [];
  const usable = routes.filter((r) => (chingchi || r.mode === "bus") && !(r.fare && r.fare.min > budget));
  const on = new Map(usable.map((r) => [r, new Set(r.stops)]));
  const starts = usable.filter((r) => on.get(r)!.has(from));
  const ends = usable.filter((r) => on.get(r)!.has(to));
  const best = new Map<string, BusTrip>();
  const offer = (rides: (Ride | null)[]) => {
    if (rides.some((r) => !r)) return;
    const trip = join(rides as Ride[]);
    if (trip.fare && trip.fare.min > budget) return;
    // Meeting a stop of an earlier ride again means the change was pointless.
    const seen = new Set(trip.rides[0].stops);
    for (const r of trip.rides.slice(1)) {
      const ahead = r.stops.slice(1);
      if (ahead.some((stop) => seen.has(stop))) return;
      ahead.forEach((stop) => seen.add(stop));
    }
    const key = trip.rides.map((r) => r.id).join("|"), old = best.get(key);
    if (!old || trip.stopCount < old.stopCount) best.set(key, trip);
  };
  for (const a of starts) {
    if (on.get(a)!.has(to)) offer([ride(a, from, to)]);
    // Leaving a bus that already goes there only helps when that bus goes the long way round.
    for (const b of ends) if (a !== b && !on.get(b)!.has(from) && !on.get(a)!.has(to))
      for (const change of on.get(a)!) if (on.get(b)!.has(change)) offer([ride(a, from, change), ride(b, change, to)]);
  }
  // A second change is only worth showing when nothing simpler exists.
  if (!best.size)
    for (const middle of usable) {
      const links = on.get(middle)!;
      for (const a of starts) {
        if (a === middle) continue;
        const first = [...on.get(a)!].filter((stop) => links.has(stop));
        if (first.length) for (const b of ends) {
          if (b === middle || b === a) continue;
          for (const y of on.get(b)!) if (links.has(y)) for (const x of first)
            if (x !== y) offer([ride(a, from, x), ride(middle, x, y), ride(b, y, to)]);
        }
      }
    }
  const rank = ranks[order];
  return [...best.values()].sort((x, y) => compare(rank(x), rank(y))).slice(0, limit);
}
export const fareText = (fare: Fare | null) =>
  !fare ? "Fare not known" : fare.min === fare.max ? `Rs ${fare.min}` : `Rs ${fare.min} to ${fare.max}`;
