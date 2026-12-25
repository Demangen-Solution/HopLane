import type { BusTrip, Ride } from "./planTrips.ts";
/** Trips that board, change and get off at the same stops for the same fare, where any listed
 * bus will do for each ride. `best` is the highest ranked one. */
export type TripGroup = { best: BusTrip; trips: BusTrip[]; codes: string[][] };

const byCode = new Intl.Collator("en", { numeric: true }).compare;
const alike = (t: BusTrip) =>
  JSON.stringify([t.fare, t.rides.map((r) => [r.from, r.to, r.mode, r.official])]);
const same = (a: string[], b: string[]) => a.length === b.length && a.every((code) => b.includes(code));

/** Joins cards until none fit together, keeping the order of the first of each. */
function join(groups: TripGroup[], fits: (a: TripGroup, b: TripGroup, differ: number) => boolean): TripGroup[] {
  for (let i = 0; i < groups.length; i++)
    for (let j = i + 1; j < groups.length; j++) {
      const a = groups[i], b = groups[j];
      if (alike(a.best) !== alike(b.best)) continue;
      if (!fits(a, b, a.codes.filter((codes, n) => !same(codes, b.codes[n])).length)) continue;
      const codes = a.codes.map((own, n) => [...new Set([...own, ...b.codes[n]])].sort(byCode));
      const next = groups.filter((g) => g !== b);
      next[i] = { best: a.best, trips: [...a.trips, ...b.trips], codes };
      return join(next, fits);
    }
  return groups;
}
/** Lists sometimes give one bus two paths; those join first. Then cards of the same length join
 * when they differ in one ride only, so every combination a card shows is a trip the planner found. */
export function groupTrips(trips: BusTrip[]): TripGroup[] {
  const each = trips.map((t) => ({ best: t, trips: [t], codes: t.rides.map((r) => [r.code]) }));
  const byBus = join(each, (_a, _b, differ) => differ === 0);
  return join(byBus, (a, b, differ) => differ <= 1 && a.best.stopCount === b.best.stopCount);
}
const shown = 4;
export const groupTitle = (g: TripGroup) =>
  g.codes
    .map((codes) => codes.slice(0, shown).join(" / ") + (codes.length > shown ? ` and ${codes.length - shown} more` : ""))
    .join(", then ");
export function groupStops({ trips }: TripGroup): string {
  const counts = trips.map((t) => t.stopCount), min = Math.min(...counts), max = Math.max(...counts);
  return min === max ? `${min} ${min === 1 ? "stop" : "stops"}` : `${min} to ${max} stops`;
}
/** The other buses that serve one ride of the best trip. */
export function otherBuses({ best, trips }: TripGroup, ride: number): Ride[] {
  const others = new Map<string, Ride>();
  for (const t of trips) {
    const r = t.rides[ride];
    if (r.code !== best.rides[ride].code && !others.has(r.code)) others.set(r.code, r);
  }
  return [...others.values()].sort((a, b) => byCode(a.code, b.code));
}
