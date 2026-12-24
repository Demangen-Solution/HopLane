export type Point = { lat: number; lon: number };
export type Fix = Point & { accuracy: number; observedAt: number };
export type Vehicle = {
  id: string;
  label: string;
  position: (Point & { accuracy: number; observedAt: string }) | null;
};
export type Leg = {
  id: string;
  kind: "walk" | "bus";
  status: "pending" | "active" | "complete" | "cancelled";
  sequence: number;
  label: string;
};
export type Context = {
  tripId: string;
  ownerId: string;
  status: "planned" | "active" | "completed" | "cancelled";
  checkedAt: string;
  legs: Leg[];
  current: {
    legId: string;
    target: Point & { name: string };
    bus: {
      routeName: string;
      direction: string;
      board: string;
      alight: string;
    } | null;
    vehicles: Vehicle[];
    waiting: {
      vehicleId: string | null;
      state: "waiting" | "boarded";
      expiresAt: string;
    } | null;
  } | null;
  reward: { points: number; isDemo: boolean } | null;
};
export const validId = (x: unknown): x is string =>
  typeof x === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x);
const number = (x: unknown, min: number, max: number): x is number =>
  typeof x === "number" && Number.isFinite(x) && x >= min && x <= max;
const string = (x: unknown): x is string =>
  typeof x === "string" && x.length > 0 && x.length <= 500;
const date = (x: unknown): x is string =>
  typeof x === "string" && Number.isFinite(Date.parse(x));
const record = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
function point(x: unknown): x is Point {
  return record(x) && number(x.lat, -90, 90) && number(x.lon, -180, 180);
}
function leg(x: unknown): x is Leg {
  return (
    record(x) &&
    validId(x.id) &&
    ["walk", "bus"].includes(x.kind as string) &&
    ["pending", "active", "complete", "cancelled"].includes(
      x.status as string,
    ) &&
    number(x.sequence, 0, 8) &&
    Number.isInteger(x.sequence) &&
    string(x.label)
  );
}
function vehicle(x: unknown): x is Vehicle {
  return (
    record(x) &&
    validId(x.id) &&
    string(x.label) &&
    (x.position === null ||
      (record(x.position) &&
        number(x.position.accuracy, 0, 60) &&
        date(x.position.observedAt) &&
        point(x.position)))
  );
}
export function parseContext(
  value: unknown,
  owner: string,
  trip: string,
): Context | null {
  if (
    !record(value) ||
    value.ownerId !== owner ||
    value.tripId !== trip ||
    !validId(owner) ||
    !validId(trip) ||
    !["planned", "active", "completed", "cancelled"].includes(
      value.status as string,
    ) ||
    !date(value.checkedAt) ||
    !Array.isArray(value.legs) ||
    !value.legs.length ||
    value.legs.length > 9 ||
    !value.legs.every(leg) ||
    !value.legs.every((l, i) => l.sequence === i) ||
    new Set(value.legs.map((l) => l.id)).size !== value.legs.length
  )
    return null;
  const next = value.legs.find((l) => l.status !== "complete");
  const c = value.current;
  if (value.status === "active") {
    if (
      !next ||
      !record(c) ||
      c.legId !== next.id ||
      !record(c.target) ||
      !string(c.target.name) ||
      !point(c.target) ||
      !Array.isArray(c.vehicles) ||
      !c.vehicles.every(vehicle)
    )
      return null;
    if (next.kind === "bus") {
      if (
        !record(c.bus) ||
        !["routeName", "direction", "board", "alight"].every((k) =>
          string((c.bus as Record<string, unknown>)[k]),
        )
      )
        return null;
    } else if (c.bus !== null || c.vehicles.length || c.waiting !== null)
      return null;
    if (
      c.waiting !== null &&
      (!record(c.waiting) ||
        !(c.waiting.vehicleId === null || validId(c.waiting.vehicleId)) ||
        !["waiting", "boarded"].includes(c.waiting.state as string) ||
        !date(c.waiting.expiresAt) ||
        (c.waiting.state === "boarded" && !validId(c.waiting.vehicleId)))
    )
      return null;
  } else if (c !== null) return null;
  if (
    value.reward !== null &&
    (!record(value.reward) ||
      !number(value.reward.points, 1, 1000000) ||
      !Number.isInteger(value.reward.points) ||
      value.reward.isDemo !== false ||
      value.status !== "completed")
  )
    return null;
  return value as unknown as Context;
}
export function freshFix(fix: Fix | null, now = Date.now()): fix is Fix {
  return (
    !!fix &&
    point(fix) &&
    number(fix.accuracy, 0, 35) &&
    number(fix.observedAt, now - 15000, now + 2000)
  );
}
const MAX_CLOCK_OFFSET = 5 * 60_000;
/** Milliseconds to add to this device's clock to compare it with server times.
 * Zero when the server time fits inside the request window; otherwise the
 * smallest correction that explains it. Implausible gaps are not corrected, so
 * an old response still reads as stale. */
export function serverClockOffset(
  checkedAt: string,
  requestedAt: number,
  receivedAt: number,
) {
  const server = Date.parse(checkedAt);
  const offset =
    server > receivedAt
      ? server - receivedAt
      : server < requestedAt
        ? server - requestedAt
        : 0;
  return Math.abs(offset) <= MAX_CLOCK_OFFSET ? offset : 0;
}
export function freshSnapshot(c: Context | null, now = Date.now()) {
  return !!c && number(Date.parse(c.checkedAt), now - 20000, now + 2000);
}
export function freshVehicle(vehicle: Vehicle, now = Date.now()) {
  return (
    !!vehicle.position &&
    number(Date.parse(vehicle.position.observedAt), now - 30000, now + 5000)
  );
}
export function waitingActive(c: Context, now = Date.now()) {
  return (
    c.current?.waiting?.state === "waiting" &&
    Date.parse(c.current.waiting.expiresAt) > now
  );
}
export function distance(a: Point, b: Point) {
  const rad = Math.PI / 180;
  const q =
    Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 +
    Math.cos(a.lat * rad) *
      Math.cos(b.lat * rad) *
      Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 6371000 * 2 * Math.asin(Math.sqrt(Math.min(1, q)));
}
export function canProgress(
  c: Context,
  fix: Fix | null,
  now = Date.now(),
  serverNow = now,
): fix is Fix {
  const current = c.current;
  const leg = c.legs.find((l) => l.id === current?.legId);
  return (
    freshSnapshot(c, serverNow) &&
    !!current &&
    !!leg &&
    freshFix(fix, now) &&
    (leg.kind === "walk" ||
      (leg.status === "active" && current.waiting?.state === "boarded")) &&
    distance(fix, current.target) <= Math.max(35, fix.accuracy + 15)
  );
}
