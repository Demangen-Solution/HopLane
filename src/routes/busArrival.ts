import type { BusRoute } from "./karachi.ts";
import { stopRows } from "./places.ts";
/** What the server knows from riders' taps. */
export type Sighting = { stop: string; seconds: number };
export type UsualWait = { low: number; high: number; riders: number; near: boolean };
export type BusTimes = { wait: UsualWait | null; seen: Sighting[] };
export type Coming = { low: number; high: number; from: string; ago: number };

const at = new Map(stopRows.map(([name, lat, lon]) => [name, { lat, lon }]));
// Assumptions, not measurements: a bus covers 10 to 22 km an hour with its stops, on
// roads a third longer than the straight line. The range on screen comes from these.
const slow = 10, fast = 22, bends = 1.3;
const farthest = 60;
function km(a: string, b: string) {
  const p = at.get(a)!, q = at.get(b)!;
  return Math.hypot((p.lat - q.lat) * 111, (p.lon - q.lon) * 100.8);
}
/** The stops in the order this bus passes them. */
export const inDirection = (route: Pick<BusRoute, "stops">, towards: string) =>
  route.stops[route.stops.length - 1] === towards ? route.stops : [...route.stops].reverse();

/** When a bus that someone boarded further up the line should reach this stop, in minutes.
 * Null when nobody was seen, the bus must have passed, or a stop's place isn't known. */
export function busComing(stops: string[], stop: string, seen: Sighting[]): Coming | null {
  if (!at.has(stop)) return null;
  let best: Coming | null = null;
  for (const s of seen) {
    if (!at.has(s.stop)) continue;
    // A route that loops passes a stop twice: take the closest pair in the right order.
    let start = -1, end = -1;
    stops.forEach((name, i) => {
      if (name === stop) for (let j = i - 1; j >= 0; j--) if (stops[j] === s.stop) {
        if (start < 0 || i - j < end - start) [start, end] = [j, i];
        break;
      }
    });
    if (start < 0) continue;
    const known = stops.slice(start, end + 1).filter((name) => at.has(name));
    const distance = bends * known.slice(1).reduce((sum, name, i) => sum + km(known[i], name), 0);
    const ago = s.seconds / 60;
    const low = Math.max(0, Math.floor((distance / fast) * 60 - ago)), high = Math.ceil((distance / slow) * 60 - ago);
    if (high < 1 || high > farthest) continue;
    if (!best || low + high < best.low + best.high) best = { low, high, from: s.stop, ago: Math.round(ago) };
  }
  return best;
}
const whole = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 0;
export function readTimes(data: unknown): BusTimes | null {
  const v = data as BusTimes | null;
  if (!v || typeof v !== "object" || !Array.isArray(v.seen) || !v.seen.every((s) => typeof s?.stop === "string" && whole(s.seconds))) return null;
  const w = v.wait;
  if (w !== null && !(typeof w === "object" && whole(w.low) && whole(w.high) && whole(w.riders) && typeof w.near === "boolean")) return null;
  return v;
}
const range = (low: number, high: number) => (low === high ? `${high}` : `${low} to ${high}`);
const minutes = (n: number) => `${n} ${n === 1 ? "minute" : "minutes"}`;
/** The headline and where it comes from. An estimate always says so. */
export function timesText(code: string, times: BusTimes, coming: Coming | null): { title: string; note: string } {
  const { wait } = times;
  const usual = wait && `Riders usually wait ${range(wait.low, wait.high)} ${wait.high === 1 ? "minute" : "minutes"}`;
  const source = wait && `From ${wait.riders} riders${wait.near ? " around this time of day" : ", at other times of day"}.`;
  if (coming)
    return {
      title: coming.low ? `${code} in about ${range(coming.low, coming.high)} minutes` : `${code} could come any time in the next ${minutes(coming.high)}`,
      note: `Estimate: a rider got on at ${coming.from} ${coming.ago < 1 ? "just now" : `${minutes(coming.ago)} ago`}. Traffic can change it.${usual ? ` ${usual}.` : ""}`,
    };
  if (usual) return { title: `${usual} for ${code}`, note: `${source} No bus was seen on the way just now.` };
  return { title: `No arrival time for ${code} yet`, note: "It comes from riders. When you tap that you're waiting and that you got on, the next person sees a time." };
}
