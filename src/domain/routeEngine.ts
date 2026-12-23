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
  const limit = q.maxMinutes ?? Infinity;
  const budget = q.budgetPkr ?? Infinity;
  const compare = (a: Metrics, b: Metrics) =>
    q.preference === "cheapest"
      ? a.farePkr - b.farePkr ||
        a.minutes - b.minutes ||
        a.walkingMeters - b.walkingMeters
      : q.preference === "fastest"
        ? a.minutes - b.minutes ||
          a.farePkr - b.farePkr ||
          a.walkingMeters - b.walkingMeters
        : balanced(a) - balanced(b);

  // Indexed boarding positions and cached exact walking distances. These remain
  // straight-line estimates, not pedestrian-safe navigation.
  const boards = new Map<string, { route: Route; index: number }[]>();
  for (const route of validRoutes) {
    for (let index = 0; index < route.stopIds.length - 1; index++) {
      const id = route.stopIds[index];
      const positions = boards.get(id) ?? [];
      positions.push({ route, index });
      boards.set(id, positions);
    }
  }
  const origin = Symbol("origin");
  type Position = string | typeof origin;
  type Edge = {
    walk: WalkLeg;
    bus: BusLeg;
    metrics: Metrics;
  };
  const exits = new Map(
    stops.map((s) => [s.id, walk(s.id, "destination", s, q.destination)]),
  );
  const edgeCache = new Map<Position, Edge[]>();
  let work = 0;
  let edgeCount = 0;
  // Refuse an exceptional catalogue/search rather than silently truncate results
  // or block a weak device indefinitely. Normal dense networks use much less.
  const countWork = () => {
    if (++work > 1_000_000) throw new RouteSearchLimitError();
  };
  const edgesFrom = (position: Position): Edge[] => {
    const cached = edgeCache.get(position);
    if (cached) return cached;
    const from = position === origin ? q.origin : byId.get(position)!;
    const fromId = position === origin ? "origin" : position;
    const edges: Edge[] = [];
    for (const [boardId, positions] of boards) {
      countWork();
      const transfer = walk(fromId, boardId, from, byId.get(boardId)!);
      if (transfer.meters > maxWalk) continue;
      for (const { route, index } of positions) {
        if (route.farePkr > budget) continue;
        let minutes = route.waitMinutes;
        for (let j = index + 1; j < route.stopIds.length; j++) {
          countWork();
          minutes += route.segmentMinutes[j - 1];
          if (transfer.minutes + minutes > limit) break;
          const bus: BusLeg = {
            kind: "bus",
            routeId: route.id,
            routeName: route.name,
            direction: route.direction,
            board: boardId,
            alight: route.stopIds[j],
            minutes,
            farePkr: route.farePkr,
          };
          if (++edgeCount > 100_000) throw new RouteSearchLimitError();
          edges.push({
            walk: transfer,
            bus,
            metrics: {
              minutes: transfer.minutes + minutes,
              farePkr: route.farePkr,
              walkingMeters: transfer.meters,
              transfers: position === origin ? 0 : 1,
            },
          });
        }
      }
    }
    edgeCache.set(position, edges);
    return edges;
  };

  // Reverse dynamic programming in boarding rounds: a suffix may use up to
  // `remaining` buses. Deliberately relax the no-repeat constraint in this
  // lower bound, so it never rules out a better valid route. Independent minima
  // additionally prove infeasibility against time and money constraints.
  type Bound = { best: Metrics; minTime: number; minFare: number };
  const memo = Array.from(
    { length: maxTransfers + 1 },
    () => new Map<string, Bound | null>(),
  );
  const suffix = (stopId: string, remaining: number): Bound | null => {
    const round = memo[remaining];
    if (round.has(stopId)) return round.get(stopId)!;
    const last = exits.get(stopId)!;
    let bound: Bound | null =
      last.meters <= maxWalk
        ? { best: walkMetrics(last), minTime: last.minutes, minFare: 0 }
        : null;
    if (remaining > 0) {
      for (const edge of edgesFrom(stopId)) {
        countWork();
        const tail = suffix(edge.bus.alight, remaining - 1);
        if (!tail) continue;
        const best = add(edge.metrics, tail.best);
        const minTime = edge.metrics.minutes + tail.minTime;
        const minFare = edge.metrics.farePkr + tail.minFare;
        bound = {
          best: !bound || compare(best, bound.best) < 0 ? best : bound.best,
          minTime: Math.min(minTime, bound?.minTime ?? Infinity),
          minFare: Math.min(minFare, bound?.minFare ?? Infinity),
        };
      }
    }
    round.set(stopId, bound);
    return bound;
  };

  // Best-first search explores only competitive prefixes. A finished plan
  // enters the same queue with its exact rank, so the first eight distinct
  // completed plans are truly ranked, not a truncated DFS sample.
  type Prefix = {
    stopId: string;
    legs: Plan["legs"];
    used: string[];
    remaining: number;
    actual: Metrics;
  };
  type Entry = { priority: Metrics; order: number } & (
    | { kind: "prefix"; prefix: Prefix }
    | { kind: "complete"; plan: Plan }
  );
  let order = 0;
  const heap = new MinHeap<Entry>(
    (a, b) =>
      compare(a.priority, b.priority) ||
      (a.kind === b.kind ? 0 : a.kind === "complete" ? -1 : 1) ||
      a.order - b.order,
  );
  const queue = (prefix: Prefix) => {
    const tail = suffix(prefix.stopId, prefix.remaining);
    if (
      !tail ||
      prefix.actual.minutes + tail.minTime > limit ||
      prefix.actual.farePkr + tail.minFare > budget
    )
      return;
    countWork();
    if (heap.size >= 50_000) throw new RouteSearchLimitError();
    heap.push({
      kind: "prefix",
      prefix,
      priority: add(prefix.actual, tail.best),
      order: order++,
    });
  };
  for (const edge of edgesFrom(origin)) {
    queue({
      stopId: edge.bus.alight,
      legs: [edge.walk, edge.bus],
      used: [edge.bus.routeId],
      remaining: maxTransfers,
      actual: edge.metrics,
    });
  }
  const results: Plan[] = [];
  const unique = new Set<string>();
  while (heap.size && results.length < 8) {
    countWork();
    const item = heap.pop()!;
    if (item.kind === "complete") {
      const key = JSON.stringify(
        item.plan.legs
          .filter((l) => l.kind === "bus")
          .map((l) => [l.routeId, l.board, l.alight]),
      );
      if (!unique.has(key)) {
        unique.add(key);
        results.push(item.plan);
      }
      continue;
    }
    const prefix = item.prefix;
    const last = exits.get(prefix.stopId)!;
    if (last.meters <= maxWalk) {
      const metrics = add(prefix.actual, walkMetrics(last));
      if (metrics.minutes <= limit && metrics.farePkr <= budget) {
        const plan: Plan = { legs: [...prefix.legs, last], ...metrics };
        if (heap.size >= 50_000) throw new RouteSearchLimitError();
        heap.push({
          kind: "complete",
          plan,
          priority: metrics,
          order: order++,
        });
      }
    }
    if (prefix.remaining === 0) continue;
    for (const edge of edgesFrom(prefix.stopId)) {
      countWork();
      if (prefix.used.includes(edge.bus.routeId)) continue;
      const actual = add(prefix.actual, edge.metrics);
      if (actual.minutes > limit || actual.farePkr > budget) continue;
      queue({
        stopId: edge.bus.alight,
        legs: [
          ...prefix.legs,
          ...(edge.walk.meters || edge.walk.from !== edge.walk.to
            ? [edge.walk]
            : []),
          edge.bus,
        ],
        used: [...prefix.used, edge.bus.routeId],
        remaining: prefix.remaining - 1,
        actual,
      });
    }
  }
  return results;
}

type Metrics = Omit<Plan, "legs">;
const balanced = (m: Metrics) =>
  m.minutes + m.farePkr / 8 + m.walkingMeters / 250 + m.transfers * 8;
const walkMetrics = (leg: WalkLeg): Metrics => ({
  minutes: leg.minutes,
  farePkr: 0,
  walkingMeters: leg.meters,
  transfers: 0,
});
const add = (a: Metrics, b: Metrics): Metrics => ({
  minutes: a.minutes + b.minutes,
  farePkr: a.farePkr + b.farePkr,
  walkingMeters: a.walkingMeters + b.walkingMeters,
  transfers: a.transfers + b.transfers,
});
export class RouteSearchLimitError extends Error {
  readonly code = "ROUTE_SEARCH_LIMIT";
  constructor() {
    super("Route search limit reached; narrow the area, budget, or transfers.");
    this.name = "RouteSearchLimitError";
  }
}

class MinHeap<T> {
  private readonly items: T[] = [];
  private readonly compare: (a: T, b: T) => number;
  constructor(compare: (a: T, b: T) => number) {
    this.compare = compare;
  }
  get size() {
    return this.items.length;
  }
  push(value: T) {
    let i = this.items.push(value) - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.compare(this.items[parent], value) <= 0) break;
      this.items[i] = this.items[parent];
      i = parent;
    }
    this.items[i] = value;
  }
  pop(): T | undefined {
    if (!this.items.length) return undefined;
    const root = this.items[0];
    const last = this.items.pop()!;
    if (!this.items.length) return root;
    let i = 0;
    while (i * 2 + 1 < this.items.length) {
      let child = i * 2 + 1;
      if (
        child + 1 < this.items.length &&
        this.compare(this.items[child + 1], this.items[child]) < 0
      )
        child++;
      if (this.compare(last, this.items[child]) <= 0) break;
      this.items[i] = this.items[child];
      i = child;
    }
    this.items[i] = last;
    return root;
  }
}
