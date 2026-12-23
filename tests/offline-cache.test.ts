import { test } from "node:test";
import assert from "node:assert/strict";
import { createOfflineCache, gpsStatus } from "../src/offline/cache.ts";
import type { Storage } from "../src/offline/cache.ts";

function fixture() {
  let time = 1_000_000;
  const rows = new Map<string, string>();
  const storage: Storage = {
    async getItem(key) {
      return rows.get(key) ?? null;
    },
    async setItem(key, value) {
      rows.set(key, value);
    },
    async removeItem(key) {
      rows.delete(key);
    },
  };
  return {
    rows,
    storage,
    cache: createOfflineCache(storage, () => time),
    now: () => time,
    advance: (ms: number) => {
      time += ms;
    },
  };
}
test("route cache persists, labels expiry/version mismatch and rejects older updates", async () => {
  const f = fixture(),
    r = {
      version: "v1",
      fetchedAt: f.now(),
      validUntil: f.now() + 2000,
      stops: [
        { id: "s1", name: "Demo A", lat: 24.8, lon: 67 },
        { id: "s2", name: "Demo B", lat: 24.9, lon: 67.05 },
      ],
      routes: [
        {
          id: "r1:east",
          name: "Demo bus",
          direction: "east",
          stopIds: ["s1", "s2"],
          segmentMinutes: [12],
          farePkr: 50,
          waitMinutes: 10,
        },
      ],
    };
  await f.cache.saveRoutes(r);
  await assert.rejects(() =>
    f.cache.saveRoutes({
      ...r,
      routes: [{ ...r.routes[0], stopIds: ["s1", "unknown"] }],
    }),
  );
  assert.equal(
    (await createOfflineCache(f.storage, f.now).loadRoutes("v1"))?.fresh,
    true,
  );
  assert.equal((await f.cache.loadRoutes("v2"))?.fresh, false);
  await f.cache.saveRoutes({ ...r, version: "old", fetchedAt: f.now() - 1 });
  assert.equal((await f.cache.loadRoutes())?.data.version, "v1");
  f.advance(2000);
  assert.equal((await f.cache.loadRoutes())?.fresh, false);
  f.advance(8 * 24 * 3600_000);
  assert.equal(await f.cache.loadRoutes(), null);
});
test("credits happen once even with two concurrent events, survive instance reload", async () => {
  const f = fixture();
  assert.deepEqual(
    await Promise.all([
      f.cache.creditDemoTrip("demo-trip", 10),
      f.cache.creditDemoTrip("demo-trip", 10),
    ]),
    [true, false],
  );
  assert.deepEqual(await createOfflineCache(f.storage, f.now).credits(), [
    { tripId: "demo-trip", coins: 10 },
  ]);
  await f.cache.clearDemo();
  assert.deepEqual(await f.cache.credits(), []);
});
test("session strips extra fields; expired session removed and corrupted data safe", async () => {
  const f = fixture();
  const session = {
    id: "demo",
    step: 1,
    expiresAt: f.now() + 100,
    privateAddress: "not stored",
  };
  await f.cache.saveSession(session);
  assert.deepEqual(await f.cache.loadSession(), {
    id: "demo",
    step: 1,
    expiresAt: f.now() + 100,
  });
  f.advance(101);
  assert.equal(await f.cache.loadSession(), null);
  f.rows.set("hoplane:offline:v1:demo-session", "{broken");
  assert.equal(await f.cache.loadSession(), null);
});
test("offline never sends, reconnect deduplicates and retries same id with backoff", async () => {
  const f = fixture();
  const a = {
    tripId: "demo",
    legId: "leg1",
    kind: "wait" as const,
    stopId: "stop",
    expiresAt: f.now() + 10_000,
  };
  const key = await f.cache.enqueue(a);
  assert.equal(await f.cache.enqueue(a), key);
  const seen: string[] = [];
  let retry = true;
  const send = async (v: { id: string }) => {
    seen.push(v.id);
    return retry ? ("retry" as const) : ("accepted" as const);
  };
  assert.deepEqual(await f.cache.drain(false, send), {
    accepted: 0,
    pending: 1,
  });
  assert.equal(seen.length, 0);
  assert.deepEqual(await f.cache.drain(true, send), {
    accepted: 0,
    pending: 1,
  });
  retry = false;
  await f.cache.drain(true, send);
  assert.equal(seen.length, 1);
  f.advance(1000);
  assert.deepEqual(await f.cache.drain(true, send), {
    accepted: 1,
    pending: 0,
  });
  assert.deepEqual(seen, [key, key]);
});
test("cancel supersedes unsent waits; expiry and rejection never replay invalid legs", async () => {
  const f = fixture();
  const a = {
    tripId: "demo",
    legId: "leg1",
    kind: "wait" as const,
    stopId: "stop",
    expiresAt: f.now() + 50,
  };
  await f.cache.enqueue(a);
  await f.cache.enqueue({ ...a, kind: "cancel", expiresAt: f.now() + 1000 });
  const seen: string[] = [];
  await f.cache.drain(true, async (v) => {
    seen.push(v.kind);
    return "accepted";
  });
  assert.deepEqual(seen, ["cancel"]);
  await f.cache.enqueue(a);
  f.advance(51);
  await f.cache.drain(true, async () => {
    assert.fail("Expired action sent");
  });
  await f.cache.enqueue({ ...a, expiresAt: f.now() + 1000 });
  await f.cache.enqueue({ ...a, kind: "board", expiresAt: f.now() + 1000 });
  assert.deepEqual(await f.cache.drain(true, async () => "rejected"), {
    accepted: 0,
    pending: 0,
  });
});
test("GPS freshness is honest when disconnected, stale, inaccurate or future", () => {
  const t = 1_000_000,
    fix = { observedAt: t, accuracy: 10 };
  assert.equal(gpsStatus(fix, true, t), "live");
  assert.equal(gpsStatus(fix, false, t), "last-known");
  assert.equal(gpsStatus(fix, true, t + 31_000), "last-known");
  assert.equal(
    gpsStatus({ ...fix, observedAt: t + 3000 }, true, t),
    "unavailable",
  );
  assert.equal(gpsStatus({ ...fix, accuracy: 100 }, true, t), "unavailable");
  assert.equal(gpsStatus(null, true, t), "unavailable");
});
