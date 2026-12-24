export type ShareMode = "progress" | "location";
export type ShareGrant = { token: string; mode: ShareMode; expiresAt: number };
export type Position = {
  lat: number;
  lon: number;
  accuracy: number;
  observedAt: number;
};
export type FamilySnapshot = {
  completedLegs: number;
  totalLegs: number;
  location: {
    lat: number;
    lon: number;
    observedAt: number;
    fresh: boolean;
  } | null;
};
const obj = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object" && !Array.isArray(v);
const number = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max;
export const validToken = (v: unknown): v is string =>
  typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
export function duration(value: string): number | null {
  if (!/^\d{1,3}$/.test(value.trim())) return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 5 && n <= 120 ? n : null;
}
export function parseGrant(
  token: unknown,
  mode: ShareMode,
  minutes: number,
  requestedAt: number,
): ShareGrant | null {
  if (
    !validToken(token) ||
    !["progress", "location"].includes(mode) ||
    !Number.isInteger(minutes) ||
    minutes < 5 ||
    minutes > 120 ||
    !Number.isFinite(requestedAt)
  )
    return null;
  // Conservative local expiry based on request start, earlier than server creation.
  return { token, mode, expiresAt: requestedAt + minutes * 60000 };
}
export function privateLink(
  origin: string | undefined,
  token: string,
): string | null {
  if (!origin || !validToken(token)) return null;
  try {
    const u = new URL(origin);
    if (
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.pathname !== "/" ||
      u.search ||
      u.hash
    )
      return null;
    return u.origin + "/family#share=" + token;
  } catch {
    return null;
  }
}
export function fragmentToken(hash: string): string | null {
  const match = /^#share=([a-f0-9]{64})$/.exec(hash);
  return match ? match[1] : null;
}
export function shouldPublish(
  grant: ShareGrant | null,
  active: boolean,
  connected: boolean,
  fix: Position | null,
  last: number,
  now = Date.now(),
): fix is Position {
  return (
    !!grant &&
    grant.mode === "location" &&
    now < grant.expiresAt &&
    active &&
    connected &&
    !!fix &&
    number(fix.lat, -90, 90) &&
    number(fix.lon, -180, 180) &&
    number(fix.accuracy, 0, 60) &&
    number(fix.observedAt, now - 60_000, now + 5_000) &&
    fix.observedAt > last + 2000
  );
}
export function parseSnapshot(
  raw: unknown,
  now = Date.now(),
): FamilySnapshot | null {
  if (
    !obj(raw) ||
    raw.status !== "active" ||
    !number(raw.total_legs, 1, 9) ||
    !Number.isInteger(raw.total_legs) ||
    !number(raw.completed_legs, 0, raw.total_legs) ||
    !Number.isInteger(raw.completed_legs)
  )
    return null;
  let location: FamilySnapshot["location"] = null;
  if (raw.location !== null) {
    if (!obj(raw.location)) return null;
    const p = raw.location;
    if (
      !number(p.lat, -90, 90) ||
      !number(p.lon, -180, 180) ||
      typeof p.observed_at !== "string" ||
      typeof p.fresh !== "boolean"
    )
      return null;
    const reported = Date.parse(p.observed_at);
    // The server rejects future fixes, so a slightly later time means this
    // viewer's clock is behind. Show it as just now instead of a dead link.
    if (!number(reported, now - 600000, now + 300000)) return null;
    const observedAt = Math.min(reported, now);
    location = {
      lat: p.lat,
      lon: p.lon,
      observedAt,
      fresh: p.fresh && now - observedAt <= 60000,
    };
  }
  return {
    completedLegs: raw.completed_legs,
    totalLegs: raw.total_legs,
    location,
  };
}
