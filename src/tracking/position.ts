export type Position = {
  lat: number;
  lon: number;
  accuracy: number;
  speed: number | null;
  heading: number | null;
  observedAt: number;
};

export type Shift = {
  id: string;
  expiresAt: number;
};

export const MAX_POSITION_AGE_MS = 60_000;

export function isFresh(p: Position, now: number): boolean {
  return (
    Number.isFinite(p.lat) &&
    p.lat >= -90 &&
    p.lat <= 90 &&
    Number.isFinite(p.lon) &&
    p.lon >= -180 &&
    p.lon <= 180 &&
    Number.isFinite(p.accuracy) &&
    p.accuracy >= 0 &&
    p.accuracy <= 60 &&
    Number.isFinite(p.observedAt) &&
    p.observedAt >= now - MAX_POSITION_AGE_MS &&
    p.observedAt <= now + 5_000
  );
}

export function shiftActive(shift: Shift, now: number) {
  return (
    Boolean(shift.id) &&
    Number.isFinite(shift.expiresAt) &&
    shift.expiresAt > now
  );
}

export function latestFresh(
  candidates: Array<Position | null | undefined>,
  now: number,
): Position | null {
  const newest = candidates
    .filter((p): p is Position => Boolean(p && isFresh(p, now)))
    .sort((a, b) => b.observedAt - a.observedAt)[0];
  if (!newest) return null;
  const validOrNull = (value: number | null, limit: number) =>
    value !== null && Number.isFinite(value) && value >= 0 && value <= limit
      ? value
      : null;
  return {
    ...newest,
    speed: validOrNull(newest.speed, 45),
    heading: validOrNull(newest.heading, 359.999),
  };
}

export function rpcPayload(shiftId: string, point: Position) {
  return {
    p_shift: shiftId,
    p_lat: point.lat,
    p_lon: point.lon,
    p_accuracy: point.accuracy,
    p_speed: point.speed,
    p_heading: point.heading,
    p_observed: new Date(point.observedAt).toISOString(),
  };
}

/** Reject legacy persisted shifts with no provable owner, and never transfer
 * a location-publishing session to a different authenticated account. */
export function trackingOwnerMatches(storedOwner: unknown, authenticatedOwner: unknown) {
  const valid = (v: unknown) => typeof v === "string" &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);
  return valid(storedOwner) && valid(authenticatedOwner) && storedOwner === authenticatedOwner;
}
