import {
  planJourneys,
  type Coord,
  type Plan,
  type Preference,
  type Route,
  type Stop,
} from "../domain/routeEngine.ts";

export type CatalogueRoute = Route & { fareIsEstimate: boolean };
export type Catalogue = {
  fetchedAt: string;
  validUntil: string | null;
  routes: CatalogueRoute[];
  stops: Stop[];
};
export type Criteria = {
  origin: Coord;
  destination: Coord;
  budgetPkr: number;
  maxMinutes: number;
  preference: Preference;
};
const record = (x: unknown): Record<string, unknown> => {
  if (!x || typeof x !== "object" || Array.isArray(x))
    throw new Error("Invalid catalogue response");
  return x as Record<string, unknown>;
};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const id = (x: unknown): string => {
  if (typeof x !== "string" || !uuid.test(x))
    throw new Error("Invalid catalogue identifier");
  return x;
};
const label = (x: unknown): string => {
  if (typeof x !== "string" || !x.trim())
    throw new Error("Invalid catalogue label");
  return x;
};
const num = (x: unknown, min: number, max: number): number => {
  if (typeof x !== "number" || !Number.isFinite(x) || x < min || x > max)
    throw new Error("Invalid catalogue number");
  return x;
};
const arr = (x: unknown, max: number): unknown[] => {
  if (!Array.isArray(x) || x.length > max)
    throw new Error("Invalid catalogue list");
  return x;
};
const date = (x: unknown): string => {
  if (typeof x !== "string" || !Number.isFinite(Date.parse(x)))
    throw new Error("Invalid catalogue timestamp");
  return x;
};
export function parseCatalogue(raw: unknown, now = Date.now(), maxAgeMs = 120_000): Catalogue {
  const a = record(raw);
  const fetchedAt = date(a.fetchedAt);
  const validUntil = a.validUntil === null ? null : date(a.validUntil);
  if (
    Date.parse(fetchedAt) > now + 60_000 ||
    Date.parse(fetchedAt) < now - maxAgeMs
  )
    throw new Error("Catalogue is stale; refresh online.");
  const stops = arr(a.stops, 5000).map((x) => {
    const s = record(x);
    return {
      id: id(s.id),
      name: label(s.name),
      lat: num(s.lat, -90, 90),
      lon: num(s.lon, -180, 180),
    };
  });
  const known = new Set(stops.map((s) => s.id));
  if (known.size !== stops.length) throw new Error("Duplicate stop");
  const routes = arr(a.routes, 100).map((x) => {
    const r = record(x);
    const stopIds = arr(r.stopIds, 5000).map(id);
    const segmentMinutes = arr(r.segmentMinutes, 5000).map((v) =>
      num(v, 1, 180),
    );
    if (
      stopIds.length < 2 ||
      new Set(stopIds).size !== stopIds.length ||
      stopIds.some((s) => !known.has(s)) ||
      segmentMinutes.length !== stopIds.length - 1 ||
      typeof r.fareIsEstimate !== "boolean"
    )
      throw new Error("Incomplete verified route data");
    return {
      id: id(r.id),
      name: label(r.name),
      direction: label(r.direction),
      stopIds,
      segmentMinutes,
      farePkr: num(r.farePkr, 0, 1000000),
      fareIsEstimate: r.fareIsEstimate,
      waitMinutes: num(r.waitMinutes, 0, 120),
    };
  });
  if (new Set(routes.map((r) => r.id)).size !== routes.length)
    throw new Error("Duplicate route");
  if (routes.length && (!validUntil || Date.parse(validUntil) <= now))
    throw new Error("Route verification expired");
  const used = new Set(routes.flatMap((r) => r.stopIds));
  return {
    fetchedAt,
    validUntil,
    routes,
    stops: stops.filter((s) => used.has(s.id)),
  };
}
export function criteriaFor(
  origin: Coord,
  destination: Coord,
  budget: string,
  minutes: string,
  preference: Preference,
): Criteria {
  if (!/^\d+$/.test(budget.trim()) || !/^\d+$/.test(minutes.trim()))
    throw new Error("Enter whole numbers for budget and minutes.");
  const budgetPkr = Number(budget),
    maxMinutes = Number(minutes);
  if (
    !Number.isSafeInteger(budgetPkr) ||
    budgetPkr > 1000000 ||
    !Number.isSafeInteger(maxMinutes) ||
    maxMinutes < 1 ||
    maxMinutes > 1440
  )
    throw new Error("Budget or time is out of range.");
  if (origin.lat === destination.lat && origin.lon === destination.lon)
    throw new Error("Choose a different destination.");
  return {
    origin: { lat: origin.lat, lon: origin.lon },
    destination: { lat: destination.lat, lon: destination.lon },
    budgetPkr,
    maxMinutes,
    preference,
  };
}
export function planCatalogue(
  catalogue: Catalogue,
  criteria: Criteria,
): Plan[] {
  // The indexed engine enforces its own explicit search and memory bounds.
  return planJourneys(catalogue.stops, catalogue.routes, {
    ...criteria,
    maxWalkMeters: 500,
    maxTransfers: 2,
  });
}
export const planKey = (plan: Plan) => JSON.stringify(plan.legs);
export function currentSelection(
  original: Plan,
  latest: Catalogue,
  criteria: Criteria,
): Plan {
  const match = planCatalogue(latest, criteria).find(
    (p) => planKey(p) === planKey(original),
  );
  if (!match)
    throw new Error(
      "Route or estimates changed. Refresh and select a new route.",
    );
  return match;
}
export function startArgs(plan: Plan, criteria: Criteria, now = Date.now()) {
  if (!plan.legs.some((l) => l.kind === "bus"))
    throw new Error("A bus leg is required");
  return {
    p_origin: criteria.origin,
    p_destination: criteria.destination,
    p_budget: criteria.budgetPkr,
    p_arrival_by: new Date(now + criteria.maxMinutes * 60_000).toISOString(),
    p_comfort: criteria.preference,
    p_legs: plan.legs.map((l) =>
      l.kind === "walk"
        ? { kind: "walk" }
        : {
            kind: "bus",
            route_id: l.routeId,
            boarding_stop: l.board,
            alighting_stop: l.alight,
          },
    ),
  };
}
/** A 4xx answer means the server rolled the request back, so no trip exists.
 * No answer, a timeout or a 5xx leaves the outcome unknown: returns null. */
export function tripRejection(
  status: number,
  message: string | undefined,
): string | null {
  if (status < 400 || status >= 500 || status === 408) return null;
  if (/active trip exists/i.test(message ?? ""))
    return "Trip not created: you already have an active trip. Use Resume active trip to open or cancel it first.";
  if (/exceeds budget/i.test(message ?? ""))
    return "Trip not created: the current fare is above your budget.";
  return "Trip not created. Refresh the routes, check your choices and try again.";
}
export function parseTripId(value: unknown) {
  return id(value);
}
