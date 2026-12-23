import { validId, type Point } from "./activeTrip.ts";

export type EtaStop = Point & {
  id: string;
  sequence: number;
  minutesFromPrevious: number;
};
export type EtaPosition = Point & {
  vehicleId: string;
  accuracy: number;
  observedAt: string;
  speedMps: number | null;
  heading: number | null;
};
export type EtaContext = {
  ownerId: string;
  tripId: string;
  legId: string;
  targetStopId: string;
  checkedAt: string;
  stops: EtaStop[];
  vehicles: EtaPosition[];
};
export type EtaResult = {
  minutes: number;
  lastUpdatedAt: string;
  remainingApproxMeters: number;
};
const rec = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const num = (x: unknown, min: number, max: number): x is number =>
  typeof x === "number" && Number.isFinite(x) && x >= min && x <= max;
const date = (x: unknown): x is string =>
  typeof x === "string" && Number.isFinite(Date.parse(x));
function stop(x: unknown): x is EtaStop {
  return (
    rec(x) &&
    validId(x.id) &&
    num(x.sequence, 0, 10000) &&
    Number.isInteger(x.sequence) &&
    num(x.minutesFromPrevious, 0, 120) &&
    num(x.lat, -90, 90) &&
    num(x.lon, -180, 180)
  );
}
function position(x: unknown): x is EtaPosition {
  return (
    rec(x) &&
    validId(x.vehicleId) &&
    num(x.lat, -90, 90) &&
    num(x.lon, -180, 180) &&
    num(x.accuracy, 0, 35) &&
    date(x.observedAt) &&
    (x.speedMps === null || num(x.speedMps, 0, 45)) &&
    (x.heading === null || num(x.heading, 0, 359.999))
  );
}
export function parseEtaContext(
  value: unknown,
  owner: string,
  trip: string,
  leg: string,
): EtaContext | null {
  if (
    !rec(value) ||
    value.ownerId !== owner ||
    value.tripId !== trip ||
    value.legId !== leg ||
    ![owner, trip, leg, value.targetStopId].every(validId) ||
    !date(value.checkedAt) ||
    !Array.isArray(value.stops) ||
    value.stops.length < 2 ||
    value.stops.length > 120 ||
    !value.stops.every(stop) ||
    !value.stops.every(
      (s, i, a) =>
        i === 0 ||
        (s.sequence > a[i - 1].sequence && s.minutesFromPrevious > 0),
    ) ||
    new Set(value.stops.map((s) => s.id)).size !== value.stops.length ||
    !value.stops.some((s) => s.id === value.targetStopId) ||
    !Array.isArray(value.vehicles) ||
    value.vehicles.length > 100 ||
    !value.vehicles.every(position) ||
    new Set(value.vehicles.map((p) => p.vehicleId)).size !==
      value.vehicles.length
  )
    return null;
  return value as unknown as EtaContext;
}
// Project one fresh fix onto local stop-to-stop chords. Chords are only a geometric proxy;
// no inferred road geometry or traffic. Hide ETA when multiple plausible segments exist.
const rad = Math.PI / 180;
function project(origin: Point, p: Point) {
  return {
    x: (p.lon - origin.lon) * rad * 6371000 * Math.cos(origin.lat * rad),
    y: (p.lat - origin.lat) * rad * 6371000,
  };
}
function headingGap(a: number, b: number) {
  return Math.abs(((a - b + 540) % 360) - 180);
}
export function estimateBusEta(
  c: EtaContext | null,
  vehicleId: string,
  now = Date.now(),
): EtaResult | null {
  if (!c || !num(Date.parse(c.checkedAt), now - 20000, now + 2000)) return null;
  const p = c.vehicles.find((v) => v.vehicleId === vehicleId);
  if (
    !p ||
    !num(Date.parse(p.observedAt), now - 30000, now + 2000) ||
    !num(p.accuracy, 0, 35) ||
    !num(p.speedMps, 1.5, 30) ||
    !num(p.heading, 0, 359.999)
  )
    return null;
  const target = c.stops.findIndex((s) => s.id === c.targetStopId);
  if (target <= 0) return null;
  const points = c.stops.map((s) => project(p, s));
  const segments = points.slice(1).map((b, i) => {
    const a = points[i],
      dx = b.x - a.x,
      dy = b.y - a.y,
      length = Math.hypot(dx, dy);
    const t = length > 0 ? -(a.x * dx + a.y * dy) / (length * length) : NaN;
    const clipped = Math.max(0, Math.min(1, t));
    return {
      i,
      length,
      t,
      clipped,
      offset: Math.hypot(a.x + clipped * dx, a.y + clipped * dy),
      bearing: (Math.atan2(dx, dy) / rad + 360) % 360,
    };
  });
  // Unknown gaps, bad stop coordinates, overlapping/parallel route patterns and reverse heading
  // are deliberately rejected rather than assigned a fabricated ETA.
  if (
    segments.some(
      (s) => !Number.isFinite(s.length) || s.length < 25 || s.length > 3500,
    )
  )
    return null;
  if (
    points[target] &&
    Math.hypot(points[target].x, points[target].y) <
      Math.max(40, p.accuracy + 15)
  )
    return null;
  const plausible = segments
    .filter(
      (s) => s.offset <= Math.max(50, p.accuracy + 25) && s.t >= 0 && s.t <= 1,
    )
    .sort((a, b) => a.offset - b.offset);
  if (plausible.length !== 1) return null;
  const s = plausible[0];
  if (s.i >= target || headingGap(p.heading, s.bearing) > 45) return null;
  // If another segment also lies within GPS uncertainty, don't claim route progress.
  if (
    segments.some(
      (other) =>
        other.i !== s.i && other.offset <= s.offset + Math.max(20, p.accuracy),
    )
  )
    return null;
  let remaining = s.length * (1 - s.clipped);
  let scheduled = c.stops[s.i + 1].minutesFromPrevious * (1 - s.clipped);
  for (let j = s.i + 1; j < target; j++) {
    remaining += segments[j].length;
    scheduled += c.stops[j + 1].minutesFromPrevious;
  }
  // The timed stop segments already approximate actual route travel incl. normal stops.
  // Never claim a faster estimate than either that baseline or chord-distance / current speed.
  const minutes = Math.ceil(Math.max(scheduled, remaining / p.speedMps / 60));
  if (!num(minutes, 1, 120) || remaining < 40) return null;
  return {
    minutes,
    lastUpdatedAt: p.observedAt,
    remainingApproxMeters: Math.ceil(remaining),
  };
}
