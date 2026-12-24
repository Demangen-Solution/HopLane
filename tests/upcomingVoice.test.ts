import test from "node:test";
import assert from "node:assert/strict";
import {
  freshUpcoming,
  nextVoice,
  onDeviceClock,
  parseUpcoming,
  initialVoice,
  type Upcoming,
} from "../src/tracking/upcoming.ts";
const id = (n: number) =>
  "00000000-0000-0000-0000-" + String(n).padStart(12, "0");
const now = Date.now();
const ctx = (at: number, count = 3, stopId = id(2)): Upcoming => ({
  shiftId: id(1),
  mode: "automatic",
  checkedAt: new Date(at).toISOString(),
  observedAt: new Date(at).toISOString(),
  stopId,
  stopName: "Chandni Chowk",
  count,
});
test("voice requires fresh current shift, distinct fixes, then announces aggregate only", () => {
  const c = ctx(now);
  assert(parseUpcoming(c, id(1)));
  assert(!parseUpcoming(c, id(9)));
  const first = nextVoice(initialVoice, c, now);
  assert.equal(first.phrase, null);
  assert.equal(nextVoice(first.state, c, now + 3000).phrase, null);
  const second = nextVoice(first.state, ctx(now + 10000), now + 10000);
  assert.match(second.phrase ?? "", /Chandni Chowk par 3 passengers/);
  assert.equal(
    nextVoice(second.state, ctx(now + 20000), now + 20000).phrase,
    null,
  );
});
test("rapid count changes coalesce and announcements are rate limited", () => {
  let s = nextVoice(initialVoice, ctx(now), now).state;
  const first = nextVoice(s, ctx(now + 10000), now + 10000);
  assert(first.phrase);
  s = first.state;
  s = nextVoice(s, ctx(now + 12000, 4), now + 12000).state;
  const denied = nextVoice(s, ctx(now + 15000, 4), now + 15000);
  assert.equal(denied.phrase, null);
  s = denied.state;
  s = nextVoice(s, ctx(now + 20000, 5), now + 20000).state;
  const updated = nextVoice(s, ctx(now + 30000, 5), now + 30000);
  assert.match(updated.phrase ?? "", /5 passengers/);
});
test("stale, parked, uncertain, and changed stop never replay obsolete alert", () => {
  const initial = nextVoice(initialVoice, ctx(now), now).state;
  assert(!freshUpcoming(ctx(now), now + 31000));
  assert.equal(nextVoice(initial, ctx(now), now + 31000).phrase, null);
  const uncertain: Upcoming = {
    ...ctx(now + 10000),
    mode: "uncertain",
    stopId: null,
    stopName: null,
    count: null,
  };
  assert.equal(nextVoice(initial, uncertain, now + 10000).phrase, null);
  const parked: Upcoming = { ...ctx(now + 10000), mode: "parked" };
  assert.equal(nextVoice(initial, parked, now + 10000).phrase, null);
  assert.equal(
    nextVoice(initial, ctx(now + 10000, 3, id(3)), now + 10000).phrase,
    null,
  );
});
test("zero count is only announced after a positive count at same stop", () => {
  assert.equal(nextVoice(initialVoice, ctx(now, 0), now).phrase, null);
  const first = nextVoice(initialVoice, ctx(now), now);
  const spoken = nextVoice(first.state, ctx(now + 10000), now + 10000);
  const zero = nextVoice(spoken.state, ctx(now + 20000, 0), now + 20000);
  assert.match(
    nextVoice(zero.state, ctx(now + 30000, 0), now + 30000).phrase ?? "",
    /koi passenger/,
  );
});
test("a wrong phone clock does not mute alerts; an old server answer stays stale", () => {
  for (const skew of [-40_000, 40_000]) {
    const raw = { ...ctx(now), checkedAt: new Date(now + skew).toISOString() };
    assert.equal(freshUpcoming(raw, now), false);
    assert.equal(freshUpcoming(onDeviceClock(raw, now - 200, now), now), true);
  }
  const old = { ...ctx(now), checkedAt: new Date(now - 3600_000).toISOString() };
  assert.equal(freshUpcoming(onDeviceClock(old, now - 200, now), now), false);
  assert.equal(onDeviceClock(null, now, now), null);
});
