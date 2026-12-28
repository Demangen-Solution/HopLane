import type { BusTrip } from "./planTrips.ts";
/** A trip the rider moves along by hand. Nothing here comes from GPS or a bus. */
export type Trip = { plan: BusTrip; ride: number; aboard: boolean; status: "active" | "arrived" | "cancelled"; pointsId?: string;
  /** Set while the rider stands at the stop. The id is there once the server knows too. */
  wait?: { since: number; id?: string } };
export const startTrip = (plan: BusTrip): Trip => ({ plan, ride: 0, aboard: false, status: "active" });
export const board = (t: Trip): Trip => (t.status === "active" ? { ...t, aboard: true, wait: undefined } : t);
export const waitHere = (t: Trip, since: number): Trip => (t.status === "active" && !t.aboard ? { ...t, wait: { since } } : t);
export function getOff(t: Trip): Trip {
  if (t.status !== "active" || !t.aboard) return t;
  const last = t.ride === t.plan.rides.length - 1;
  return last ? { ...t, status: "arrived" } : { ...t, ride: t.ride + 1, aboard: false };
}
export const cancel = (t: Trip): Trip => (t.status === "active" ? { ...t, status: "cancelled", wait: undefined } : t);

const text = (v: unknown): v is string => typeof v === "string" && v.length > 0 && v.length < 400;
/** Saved text may be old or damaged; anything unexpected counts as no trip. */
export function readTrip(saved: string | null): Trip | null {
  try {
    const t = JSON.parse(saved ?? "null") as Trip | null;
    if (!t || !["active", "arrived", "cancelled"].includes(t.status) || typeof t.aboard !== "boolean") return null;
    const rides = t.plan.rides;
    const good = Array.isArray(rides) && rides.length > 0 && Number.isInteger(t.ride) && t.ride >= 0 && t.ride < rides.length &&
      Number.isFinite(t.plan.stopCount) && (t.plan.fare === null || (Number.isFinite(t.plan.fare.min) && Number.isFinite(t.plan.fare.max))) &&
      rides.every((r) => [r.code, r.kind, r.from, r.to, r.towards].every(text) && Array.isArray(r.stops) && r.stops.length > 1 && r.stops.every(text));
    const wait = t.wait === undefined || (Number.isFinite(t.wait?.since) && (t.wait.id === undefined || text(t.wait.id)));
    return good && wait && (t.pointsId === undefined || text(t.pointsId)) ? t : null;
  } catch {
    return null;
  }
}
