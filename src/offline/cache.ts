export interface Storage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}
export type RouteStop = { id: string; name: string; lat: number; lon: number };
export type CachedRoute = {
  id: string;
  name: string;
  direction: string;
  stopIds: string[];
  segmentMinutes: number[];
  farePkr: number;
  waitMinutes: number;
};
export type RouteCache = {
  version: string;
  fetchedAt: number;
  validUntil: number;
  stops: RouteStop[];
  routes: CachedRoute[];
};
export type DemoSession = { id: string; step: number; expiresAt: number };
export type Credit = { tripId: string; coins: number };
export type PendingAction = {
  id: string;
  tripId: string;
  legId: string;
  kind: "wait" | "board" | "cancel";
  stopId: string;
  expiresAt: number;
  nextAttemptAt: number;
  attempts: number;
};
const KEYS = {
  routes: "hoplane:offline:v1:routes",
  session: "hoplane:offline:v1:demo-session",
  wallet: "hoplane:offline:v1:demo-wallet",
  queue: "hoplane:offline:v1:demo-queue",
} as const;
const HOUR = 3600_000;
const MAX_ROUTE_STOPS = 4000;
const MAX_CREDITS = 5000;
const MAX_QUEUE = 100;
const id = (v: unknown): v is string =>
  typeof v === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
const obj = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const int = (v: unknown): v is number => num(v) && Number.isSafeInteger(v);
const validCoord = (v: unknown, max: number): v is number =>
  num(v) && Math.abs(v) <= max;
const publicId = (v: unknown): v is string =>
  typeof v === "string" && /^[a-zA-Z0-9_.:-]{1,128}$/.test(v);
const label = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= 160;
function cleanRoute(v: unknown): RouteCache | null {
  if (
    !obj(v) ||
    !id(v.version) ||
    !num(v.fetchedAt) ||
    !num(v.validUntil) ||
    v.validUntil <= v.fetchedAt ||
    !Array.isArray(v.stops) ||
    v.stops.length > MAX_ROUTE_STOPS ||
    !Array.isArray(v.routes) ||
    v.routes.length > 500
  )
    return null;
  const stops: RouteStop[] = [];
  const stopIds = new Set<string>();
  for (const s of v.stops) {
    if (
      !obj(s) ||
      !publicId(s.id) ||
      !label(s.name) ||
      stopIds.has(s.id) ||
      !validCoord(s.lat, 90) ||
      !validCoord(s.lon, 180)
    )
      return null;
    stops.push({ id: s.id, name: s.name, lat: s.lat, lon: s.lon });
    stopIds.add(s.id);
  }
  const routes: CachedRoute[] = [];
  const routeIds = new Set<string>();
  for (const r of v.routes) {
    if (
      !obj(r) ||
      !publicId(r.id) ||
      routeIds.has(r.id) ||
      !label(r.name) ||
      !label(r.direction) ||
      !Array.isArray(r.stopIds) ||
      r.stopIds.length < 2 ||
      r.stopIds.length > 200 ||
      !r.stopIds.every((i) => publicId(i) && stopIds.has(i)) ||
      !Array.isArray(r.segmentMinutes) ||
      r.segmentMinutes.length !== r.stopIds.length - 1 ||
      !r.segmentMinutes.every((m) => num(m) && m > 0 && m <= 180) ||
      !num(r.farePkr) ||
      r.farePkr < 0 ||
      r.farePkr > 10000 ||
      !num(r.waitMinutes) ||
      r.waitMinutes < 0 ||
      r.waitMinutes > 120
    )
      return null;
    routes.push({
      id: r.id,
      name: r.name,
      direction: r.direction,
      stopIds: r.stopIds,
      segmentMinutes: r.segmentMinutes,
      farePkr: r.farePkr,
      waitMinutes: r.waitMinutes,
    });
    routeIds.add(r.id);
  }
  return {
    version: v.version,
    fetchedAt: v.fetchedAt,
    validUntil: v.validUntil,
    stops,
    routes,
  };
}
function cleanSession(v: unknown): DemoSession | null {
  return obj(v) &&
    id(v.id) &&
    int(v.step) &&
    v.step >= 0 &&
    v.step <= 100 &&
    num(v.expiresAt)
    ? { id: v.id, step: v.step, expiresAt: v.expiresAt }
    : null;
}
function cleanCredits(v: unknown): Credit[] {
  if (!Array.isArray(v) || v.length > MAX_CREDITS) return [];
  const seen = new Set<string>(),
    credits: Credit[] = [];
  for (const c of v) {
    if (
      !obj(c) ||
      !id(c.tripId) ||
      !int(c.coins) ||
      c.coins < 1 ||
      c.coins > 10000 ||
      seen.has(c.tripId)
    )
      continue;
    credits.push({ tripId: c.tripId, coins: c.coins });
    seen.add(c.tripId);
  }
  return credits;
}
export function actionId(
  tripId: string,
  legId: string,
  kind: PendingAction["kind"],
): string {
  if (!id(tripId) || !id(legId) || !["wait", "board", "cancel"].includes(kind))
    throw Error("Invalid action identity");
  return `demo:${tripId}:${legId}:${kind}`;
}
function cleanAction(v: unknown): PendingAction | null {
  if (
    !obj(v) ||
    !id(v.tripId) ||
    !id(v.legId) ||
    !id(v.stopId) ||
    (v.kind !== "wait" && v.kind !== "board" && v.kind !== "cancel") ||
    !num(v.expiresAt) ||
    !num(v.nextAttemptAt) ||
    !int(v.attempts) ||
    v.attempts < 0 ||
    v.attempts > 5
  )
    return null;
  if (v.id !== actionId(v.tripId, v.legId, v.kind)) return null;
  return {
    id: v.id,
    tripId: v.tripId,
    legId: v.legId,
    kind: v.kind,
    stopId: v.stopId,
    expiresAt: v.expiresAt,
    nextAttemptAt: v.nextAttemptAt,
    attempts: v.attempts,
  };
}
function cleanQueue(v: unknown, now: number): PendingAction[] {
  if (!Array.isArray(v) || v.length > MAX_QUEUE) return [];
  const out: PendingAction[] = [],
    seen = new Set<string>();
  for (const a of v) {
    const action = cleanAction(a);
    if (action && action.expiresAt > now && !seen.has(action.id)) {
      seen.add(action.id);
      out.push(action);
    }
  }
  return out;
}
/** One cache instance per app. Serializes local writes; this is not a cross-tab lock
 * nor a production reward ledger. Only public route stops and synthetic demo state. */
export function createOfflineCache(storage: Storage, clock = Date.now) {
  let tail: Promise<unknown> = Promise.resolve();
  function serial<T>(work: () => Promise<T>): Promise<T> {
    const p = tail.then(work, work);
    tail = p.catch(() => undefined);
    return p;
  }
  async function read(key: string): Promise<unknown> {
    const raw = await storage.getItem(key);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      await storage.removeItem(key);
      return null;
    }
  }
  const write = (key: string, value: unknown) =>
    storage.setItem(key, JSON.stringify(value));
  return {
    saveRoutes: (routes: RouteCache) =>
      serial(async () => {
        const r = cleanRoute(routes);
        if (
          !r ||
          r.fetchedAt > clock() ||
          r.validUntil <= clock() ||
          r.validUntil - r.fetchedAt > 24 * 7 * HOUR
        )
          throw Error("Invalid route cache");
        const old = cleanRoute(await read(KEYS.routes));
        if (!old || old.fetchedAt <= r.fetchedAt) await write(KEYS.routes, r);
      }),
    loadRoutes: (requiredVersion?: string) =>
      serial(async () => {
        const r = cleanRoute(await read(KEYS.routes));
        if (
          !r ||
          r.fetchedAt > clock() ||
          clock() - r.fetchedAt > 24 * 7 * HOUR
        ) {
          await storage.removeItem(KEYS.routes);
          return null;
        }
        return {
          data: r,
          fresh:
            clock() < r.validUntil &&
            (!requiredVersion || requiredVersion === r.version),
        };
      }),
    saveSession: (session: DemoSession) =>
      serial(async () => {
        const clean = cleanSession(session);
        if (
          !clean ||
          clean.expiresAt <= clock() ||
          clean.expiresAt - clock() > 24 * HOUR
        )
          throw Error("Invalid demo session");
        await write(KEYS.session, clean);
      }),
    loadSession: () =>
      serial(async () => {
        const session = cleanSession(await read(KEYS.session));
        if (!session || session.expiresAt <= clock()) {
          await storage.removeItem(KEYS.session);
          return null;
        }
        return session;
      }),
    credits: () => serial(async () => cleanCredits(await read(KEYS.wallet))),
    creditDemoTrip: (tripId: string, coins: number) =>
      serial(async () => {
        if (!id(tripId) || !int(coins) || coins < 1 || coins > 10000)
          throw Error("Invalid demo credit");
        const ledger = cleanCredits(await read(KEYS.wallet));
        if (ledger.some((c) => c.tripId === tripId)) return false;
        if (ledger.length >= MAX_CREDITS) throw Error("Demo ledger full");
        ledger.push({ tripId, coins });
        await write(KEYS.wallet, ledger);
        return true;
      }),
    enqueue: (
      input: Pick<
        PendingAction,
        "tripId" | "legId" | "kind" | "stopId" | "expiresAt"
      >,
    ) =>
      serial(async () => {
        const now = clock();
        const clean = cleanAction({
          ...input,
          id: actionId(input.tripId, input.legId, input.kind),
          nextAttemptAt: now,
          attempts: 0,
        });
        if (
          !clean ||
          clean.expiresAt <= now ||
          clean.expiresAt - now > 15 * 60_000
        )
          throw Error("Invalid demo action");
        let queue = cleanQueue(await read(KEYS.queue), now);
        if (queue.some((a) => a.id === clean.id)) return clean.id;
        // A cancellation invalidates unsent waiting/boarding intents on the same leg.
        if (clean.kind === "cancel")
          queue = queue.filter(
            (a) => a.tripId !== clean.tripId || a.legId !== clean.legId,
          );
        // Do not resurrect earlier waiting intents after a boarding/cancellation.
        if (
          clean.kind !== "cancel" &&
          queue.some(
            (a) =>
              a.tripId === clean.tripId &&
              a.legId === clean.legId &&
              (a.kind === "cancel" ||
                (clean.kind === "wait" && a.kind === "board")),
          )
        )
          throw Error("Demo leg already advanced");
        if (queue.length >= MAX_QUEUE) throw Error("Demo queue full");
        queue.push(clean);
        await write(KEYS.queue, queue);
        return clean.id;
      }),
    /** Only call with an explicit synthetic demo transport. Reconnect drains FIFO,
     * uses the same action ID and stops on retryable failure. */
    drain: (
      online: boolean,
      send: (
        action: PendingAction,
      ) => Promise<"accepted" | "retry" | "rejected">,
    ) =>
      serial(async () => {
        let queue = cleanQueue(await read(KEYS.queue), clock());
        await write(KEYS.queue, queue);
        let accepted = 0;
        while (online && queue.length) {
          const a = queue[0],
            now = clock();
          if (a.expiresAt <= now) {
            queue.shift();
            await write(KEYS.queue, queue);
            continue;
          }
          if (a.nextAttemptAt > now) break;
          let result: "accepted" | "retry" | "rejected";
          try {
            result = await send(a);
          } catch {
            result = "retry";
          }
          if (result === "accepted") {
            accepted++;
            queue.shift();
          } else if (result === "rejected" || a.attempts >= 4) {
            // Server refusal/attempt exhaustion invalidates subsequent same-leg actions.
            queue = queue.filter(
              (item) => item.tripId !== a.tripId || item.legId !== a.legId,
            );
          } else {
            queue[0] = {
              ...a,
              attempts: a.attempts + 1,
              nextAttemptAt: clock() + Math.min(60_000, 1000 * 2 ** a.attempts),
            };
            await write(KEYS.queue, queue);
            break;
          }
          await write(KEYS.queue, queue);
        }
        return { accepted, pending: queue.length };
      }),
    clearDemo: () =>
      serial(async () => {
        for (const key of [KEYS.session, KEYS.wallet, KEYS.queue])
          await storage.removeItem(key);
      }),
  };
}
/** Never persist GPS. Missing, old, future, inaccurate, or offline fixes cannot be live. */
export function gpsStatus(
  fix: { observedAt: number; accuracy: number } | null,
  online: boolean,
  now = Date.now(),
): "live" | "last-known" | "unavailable" {
  if (
    !fix ||
    !num(fix.observedAt) ||
    !num(fix.accuracy) ||
    fix.accuracy < 0 ||
    fix.accuracy > 60 ||
    fix.observedAt > now + 2000
  )
    return "unavailable";
  return online && now - fix.observedAt <= 30_000 ? "live" : "last-known";
}
