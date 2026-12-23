import type { SharedJourney, SharedLeg, SharedPreference } from "./catalogue";
function object(x: unknown): Record<string, unknown> {
  if (!x || typeof x !== "object" || Array.isArray(x)) throw new Error("Invalid guidance record.");
  return x as Record<string, unknown>;
}
function text(x: unknown): string {
  if (typeof x !== "string" || !x.trim() || x.length > 150) throw new Error("Invalid stop.");
  return x;
}
function sourceUrl(x: unknown): string {
  if (typeof x !== "string" || x.length > 2000 || /\s/.test(x)) throw new Error("Invalid source.");
  const u = new URL(x);
  if (u.protocol !== "https:" || !u.hostname || u.username || u.password) throw new Error("Invalid source.");
  return u.href;
}
function amount(x: unknown, minimum: number, maximum: number): number {
  if (typeof x !== "number" || !Number.isFinite(x) || x < minimum || x > maximum) throw new Error("Invalid estimate.");
  return x;
}
function norm(x: string) { return x.trim().toLowerCase(); }
export function parseVerifiedJourneys(value: unknown, from: string, to: string, preference: SharedPreference, now = Date.now()): SharedJourney[] {
  if (!Array.isArray(value) || value.length > 20) return [];
  const results: SharedJourney[] = [];
  for (const input of value) try {
    const row = object(input);
    const id = text(row.id);
    const origin = text(row.origin); const destination = text(row.destination);
    if (norm(origin) !== norm(from) || norm(destination) !== norm(to)) continue;
    const verifiedAt = row.verified_at; const expiresAt = row.expires_at;
    if (typeof verifiedAt !== "string" || typeof expiresAt !== "string") continue;
    const verified = Date.parse(verifiedAt); const expiry = Date.parse(expiresAt);
    if (!Number.isFinite(verified) || !Number.isFinite(expiry) || verified > now || expiry <= now || expiry > verified + 90*86400000) continue;
    const source = sourceUrl(row.source_url);
    if (!Array.isArray(row.legs) || !row.legs.length || row.legs.length > 20) continue;
    let previous = origin; let rides = 0;
    const legs: SharedLeg[] = row.legs.map(item => {
      const leg = object(item); const from = text(leg.from); const to = text(leg.to);
      if (previous !== from) throw new Error("Non-contiguous stops.");
      previous = to;
      const minutes = amount(leg.minutes,1,720);
      if (leg.kind === "walk") return {kind:"walk",from,to,minutes,metres:amount(leg.metres,1,20000)};
      if (leg.kind !== "ride" || (leg.mode !== "chingchi" && leg.mode !== "shared-rickshaw") || (preference !== "all" && preference !== leg.mode)) throw new Error("Invalid mode.");
      if (!Array.isArray(leg.stops) || leg.stops.length > 50) throw new Error("Invalid stops.");
      rides++;
      return {kind:"ride",mode:leg.mode,from,to,minutes,farePkr:amount(leg.farePkr,0,100000),stops:leg.stops.map(text),sourceUrl:sourceUrl(leg.sourceUrl)};
    });
    if (!rides || previous !== destination) continue;
    results.push({id,origin,destination,source:"verified-static",sourceUrl:source,verifiedAt,expiresAt,legs});
  } catch { /* Ignore malformed/unverified route rather than invent alternatives. */ }
  return results;
}
