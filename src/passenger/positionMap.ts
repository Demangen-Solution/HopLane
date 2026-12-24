import type { FeatureCollection, Point as GeoPoint } from "geojson";
import {
  freshFix,
  freshVehicle,
  type Fix,
  type Point,
  type Vehicle,
} from "./activeTrip.ts";

export type PositionMapProps = {
  target: Point;
  vehicles: Vehicle[];
  fix: Fix | null;
  connected: boolean;
  now: number;
  /** Device time corrected to the server clock; bus fixes are compared to it. */
  serverNow?: number;
};
export type MarkerPoint = Point & {
  key: string;
  label: string;
  kind: "target" | "passenger" | "bus";
  color: string;
  fresh: boolean;
  observedAt: number | null;
};
const validPoint = (p: Point) =>
  Number.isFinite(p.lat) &&
  Number.isFinite(p.lon) &&
  Math.abs(p.lat) <= 85 &&
  Math.abs(p.lon) <= 180;
export function mapMarkers({
  target,
  vehicles,
  fix,
  connected,
  now,
  serverNow = now,
}: PositionMapProps): MarkerPoint[] {
  const result: MarkerPoint[] = [];
  if (validPoint(target))
    result.push({
      ...target,
      key: "target",
      label: "Target",
      kind: "target",
      color: "#15332D",
      fresh: false,
      observedAt: null,
    });
  if (fix && freshFix(fix, now) && validPoint(fix))
    result.push({
      ...fix,
      key: "passenger",
      label: "You",
      kind: "passenger",
      color: "#006B51",
      fresh: true,
      observedAt: fix.observedAt,
    });
  const seen = new Set<string>();
  for (const v of vehicles) {
    if (!v.position || !validPoint(v.position) || seen.has(v.id)) continue;
    if (
      !Number.isFinite(v.position.accuracy) ||
      v.position.accuracy < 0 ||
      v.position.accuracy > 60
    )
      continue;
    const observedAt = Date.parse(v.position.observedAt);
    if (!Number.isFinite(observedAt) || observedAt > serverNow + 5000) continue;
    seen.add(v.id);
    const fresh = connected && freshVehicle(v, serverNow);
    result.push({
      ...v.position,
      key: "bus:" + v.id,
      label: v.label,
      kind: "bus",
      color: fresh ? "#245CB0" : "#777777",
      fresh,
      observedAt,
    });
  }
  return result;
}
// Explicit approval + public HTTPS style URL; never silently pick a tile provider.
// Authentication-bearing URLs and non-HTTPS endpoints are not accepted.
export function approvedStyleUrl(
  value: string | undefined,
  approved: string | undefined,
  connected: boolean,
): string | undefined {
  if (approved !== "true" || !connected || !value) return undefined;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.search ||
      url.hash
    )
      return undefined;
    return url.href;
  } catch {
    return undefined;
  }
}
export function canAnimateMarker(
  previous: MarkerPoint | undefined,
  next: MarkerPoint,
  now: number,
): boolean {
  return (
    !!previous &&
    previous.key === next.key &&
    next.kind === "bus" &&
    previous.fresh &&
    next.fresh &&
    previous.observedAt !== null &&
    next.observedAt !== null &&
    previous.observedAt >= now - 30000 &&
    next.observedAt > previous.observedAt &&
    Math.abs(next.lon - previous.lon) < 180 &&
    (previous.lat !== next.lat || previous.lon !== next.lon)
  );
}
export function interpolateMarker(
  from: MarkerPoint,
  to: MarkerPoint,
  fraction: number,
): MarkerPoint {
  if (
    !Number.isFinite(fraction) ||
    !canAnimateMarker(from, to, to.observedAt ?? 0)
  )
    return to;
  const p = Math.min(1, Math.max(0, fraction));
  return {
    ...to,
    lat: from.lat + (to.lat - from.lat) * p,
    lon: from.lon + (to.lon - from.lon) * p,
  };
}
export const markerFeatures = (
  markers: MarkerPoint[],
): FeatureCollection<GeoPoint> => ({
  type: "FeatureCollection",
  features: markers.map((m) => ({
    type: "Feature",
    geometry: { type: "Point", coordinates: [m.lon, m.lat] },
    properties: { key: m.key, label: m.label, color: m.color, kind: m.kind },
  })),
});
export function markerBounds(
  markers: MarkerPoint[],
): [number, number, number, number] | undefined {
  if (!markers.length) return undefined;
  let west = Math.min(...markers.map((m) => m.lon)),
    east = Math.max(...markers.map((m) => m.lon));
  let south = Math.min(...markers.map((m) => m.lat)),
    north = Math.max(...markers.map((m) => m.lat));
  if (east - west < 0.001) {
    west = Math.max(-180, west - 0.001);
    east = Math.min(180, east + 0.001);
  }
  if (north - south < 0.001) {
    south = Math.max(-85, south - 0.001);
    north = Math.min(85, north + 0.001);
  }
  return [west, south, east, north];
}
