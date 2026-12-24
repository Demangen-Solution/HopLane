import { test } from "node:test";
import assert from "node:assert/strict";
import {
  duration,
  fragmentToken,
  parseGrant,
  parseSnapshot,
  privateLink,
  shouldPublish,
  validToken,
} from "../src/family/share.ts";
const token = "a".repeat(64),
  now = Date.now();
test("duration, private URL and strict fragment handling", () => {
  assert.equal(duration("5"), 5);
  assert.equal(duration("120"), 120);
  for (const value of ["4", "121", "1e2", "5.5", ""])
    assert.equal(duration(value), null);
  assert.equal(validToken(token), true);
  assert.equal(validToken(token + "a"), false);
  assert.equal(
    privateLink("https://example.com", token),
    "https://example.com/family#share=" + token,
  );
  for (const origin of [
    "http://example.com",
    "https://a:b@example.com",
    "https://example.com?x=y",
    "https://example.com/a",
  ])
    assert.equal(privateLink(origin, token), null);
  assert.equal(fragmentToken("#share=" + token), token);
  assert.equal(fragmentToken("?share=" + token), null);
});
test("consent, expiry, focus, connection, accuracy and freshness gate position publishing", () => {
  const p = { lat: 24.8, lon: 67.1, accuracy: 20, observedAt: now };
  const share = parseGrant(token, "location", 5, now)!;
  assert.equal(share.expiresAt, now + 300000);
  assert.equal(shouldPublish(share, true, true, p, 0, now), true);
  assert.equal(
    shouldPublish(parseGrant(token, "progress", 5, now), true, true, p, 0, now),
    false,
  );
  assert.equal(shouldPublish(share, false, true, p, 0, now), false);
  assert.equal(shouldPublish(share, true, false, p, 0, now), false);
  assert.equal(shouldPublish(share, true, true, p, 0, now + 300000), false);
  assert.equal(
    shouldPublish(share, true, true, { ...p, accuracy: 61 }, 0, now),
    false,
  );
  assert.equal(
    shouldPublish(share, true, true, { ...p, observedAt: now - 60001 }, 0, now),
    false,
  );
  assert.equal(shouldPublish(share, true, true, p, now - 1000, now), false);
});
test("viewer validates progress and discards identity, stale or malformed private data", () => {
  const fresh = {
    status: "active",
    completed_legs: 1,
    total_legs: 3,
    location: {
      lat: 24.8,
      lon: 67.1,
      observed_at: new Date(now).toISOString(),
      fresh: true,
    },
    owner: "untrusted",
  };
  assert.deepEqual(parseSnapshot({ ...fresh, location: null }, now), {
    completedLegs: 1,
    totalLegs: 3,
    location: null,
  });
  assert.equal(parseSnapshot(fresh, now)?.location?.fresh, true);
  const old = {
    ...fresh,
    location: {
      ...fresh.location,
      observed_at: new Date(now - 70000).toISOString(),
    },
  };
  assert.equal(parseSnapshot(old, now)?.location?.fresh, false);
  assert.equal(
    parseSnapshot(
      {
        ...fresh,
        location: {
          ...fresh.location,
          observed_at: new Date(now - 700000).toISOString(),
        },
      },
      now,
    ),
    null,
  );
  assert.equal(parseSnapshot({ ...fresh, completed_legs: 4 }, now), null);
  assert.equal(parseSnapshot(null, now), null);
});
test("a viewer whose clock is slightly behind still sees the trip", () => {
  const at = (ms: number) => ({
    status: "active",
    completed_legs: 1,
    total_legs: 3,
    location: { lat: 24.8, lon: 67.1, observed_at: new Date(now + ms).toISOString(), fresh: true },
  });
  assert.equal(parseSnapshot(at(10000), now)?.location?.observedAt, now);
  assert.equal(parseSnapshot(at(600000), now), null);
});
