export type Coord = { lat: number; lon: number };
export type Stop = Coord & { id: string; name: string };
export type Route = {
  id: string;
  name: string;
  direction: string;
  stopIds: string[];
  segmentMinutes: number[];
  farePkr: number;
  waitMinutes: number;
};
export type BusLeg = {
  kind: "bus";
  routeId: string;
  routeName: string;
  direction: string;
  board: string;
  alight: string;
  minutes: number;
  farePkr: number;
};
export type WalkLeg = {
  kind: "walk";
  from: string;
  to: string;
  meters: number;
  minutes: number;
};
export type Plan = {
  legs: (BusLeg | WalkLeg)[];
  minutes: number;
  farePkr: number;
  walkingMeters: number;
  transfers: number;
};
export type Preference = "cheapest" | "fastest" | "balanced";
export type Query = {
  origin: Coord;
  destination: Coord;
  budgetPkr?: number;
  maxMinutes?: number;
  preference?: Preference;
  maxWalkMeters?: number;
  maxTransfers?: number;
};
const rad = (a: number) => (a * Math.PI) / 180;
export function distanceMeters(a: Coord, b: Coord): number {
  const dLat = rad(b.lat - a.lat),
    dLon = rad(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return (
    6371000 *
    2 *
    Math.atan2(Math.sqrt(Math.min(1, h)), Math.sqrt(Math.max(0, 1 - h)))
  );
}
const walk = (from: string, to: string, a: Coord, b: Coord): WalkLeg => {
  const meters = Math.round(distanceMeters(a, b) * 1.25);
  return { kind: "walk", from, to, meters, minutes: Math.ceil(meters / 70) };
};
const validCoord = (v: Coord) =>
  Number.isFinite(v.lat) &&
  Number.isFinite(v.lon) &&
  Math.abs(v.lat) <= 90 &&
  Math.abs(v.lon) <= 180;
export function planJourneys(stops: Stop[], routes: Route[], q: Query): Plan[] {
  if (!validCoord(q.origin) || !validCoord(q.destination))
    throw new Error("Invalid coordinates");
  const maxWalk = q.maxWalkMeters ?? 900,
    maxTransfers = q.maxTransfers ?? 2;
  if (
    !Number.isFinite(maxWalk) ||
    maxWalk < 0 ||
    !Number.isInteger(maxTransfers) ||
    maxTransfers < 0 ||
    maxTransfers > 3
  )
    throw new Error("Invalid journey limits");
  if (
    q.budgetPkr !== undefined &&
    (!Number.isFinite(q.budgetPkr) || q.budgetPkr < 0)
  )
    throw new Error("Invalid budget");
  if (
    q.maxMinutes !== undefined &&
    (!Number.isFinite(q.maxMinutes) || q.maxMinutes < 0)
  )
    throw new Error("Invalid deadline");
  const byId = new Map(stops.map((s) => [s.id, s]));
  if (byId.size !== stops.length || stops.some((s) => !validCoord(s)))
    throw new Error("Invalid stop data");
  const validRoutes = routes.filter(
    (r) =>
      r.stopIds.length >= 2 &&
      new Set(r.stopIds).size === r.stopIds.length &&
      r.stopIds.every((id) => byId.has(id)) &&
      r.segmentMinutes.length === r.stopIds.length - 1 &&
      r.segmentMinutes.every((n) => Number.isFinite(n) && n > 0) &&
      Number.isFinite(r.farePkr) &&
      r.farePkr >= 0 &&
      Number.isFinite(r.waitMinutes) &&
      r.waitMinutes >= 0,
  );
  const candidates: Plan[] = [];
  const finish = (legs: (BusLeg | WalkLeg)[]) => {
    const bus = legs.filter((l) => l.kind === "bus");
    const p: Plan = {
      legs,
      minutes: legs.reduce((s, l) => s + l.minutes, 0),
      farePkr: bus.reduce((s, l) => s + l.farePkr, 0),
      walkingMeters: legs.reduce(
        (s, l) => s + (l.kind === "walk" ? l.meters : 0),
        0,
      ),
      transfers: Math.max(0, bus.length - 1),
    };
    if (
      p.farePkr <= (q.budgetPkr ?? Infinity) &&
      p.minutes <= (q.maxMinutes ?? Infinity)
    )
      candidates.push(p);
  };
  // Inputs are small verified route fixtures. Do not imply pedestrian safety: straight-line walk is an estimate.
  const explore = (
    at: Stop,
    legs: (BusLeg | WalkLeg)[],
    used: Set<string>,
    depth: number,
  ) => {
    if (depth > maxTransfers) return;
    for (const r of validRoutes) {
      if (used.has(r.id)) continue;
      for (let i = 0; i < r.stopIds.length - 1; i++) {
        const b = byId.get(r.stopIds[i])!;
        const transfer = walk(at.id, b.id, at, b);
        if (transfer.meters > maxWalk) continue;
        let minutes = r.waitMinutes;
        for (let j = i + 1; j < r.stopIds.length; j++) {
          minutes += r.segmentMinutes[j - 1];
          const a = byId.get(r.stopIds[j])!;
          const leg: BusLeg = {
            kind: "bus",
            routeId: r.id,
            routeName: r.name,
            direction: r.direction,
            board: b.id,
            alight: a.id,
            minutes,
            farePkr: r.farePkr,
          };
          const next = [
            ...legs,
            ...(transfer.meters || at.id !== b.id ? [transfer] : []),
            leg,
          ];
          const last = walk(a.id, "destination", a, q.destination);
          if (last.meters <= maxWalk) finish([...next, last]);
          if (depth < maxTransfers)
            explore(a, next, new Set([...used, r.id]), depth + 1);
        }
      }
    }
  };
  for (const s of stops) {
    const first = walk("origin", s.id, q.origin, s);
    if (first.meters <= maxWalk) explore(s, [first], new Set(), 0);
  }
  const score = (p: Plan) =>
    q.preference === "cheapest"
      ? p.farePkr * 10000 + p.minutes
      : q.preference === "fastest"
        ? p.minutes * 10000 + p.farePkr
        : p.minutes + p.farePkr / 8 + p.walkingMeters / 250 + p.transfers * 8;
  const key = (p: Plan) =>
    p.legs
      .filter((l) => l.kind === "bus")
      .map((l) => `${l.routeId}:${l.board}:${l.alight}`)
      .join("|");
  const unique = new Map<string, Plan>();
  for (const p of candidates.sort((a, b) => score(a) - score(b))) {
    if (!unique.has(key(p))) unique.set(key(p), p);
  }
  return [...unique.values()].slice(0, 8);
}
