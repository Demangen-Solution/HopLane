import test from "node:test";
import assert from "node:assert/strict";
import { createRefreshQueue } from "../src/passenger/refreshQueue.ts";
const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
test("a post-mutation refresh cannot be dropped by an earlier poll", async () => {
  const resolves: (() => void)[] = [];
  let reads = 0;
  const refresh = createRefreshQueue(() => {
    reads++;
    return new Promise<void>((resolve) => resolves.push(resolve));
  });
  const poll = refresh();
  await tick();
  assert.equal(reads, 1);
  const mutationRefresh = refresh(true);
  assert.equal(refresh(), mutationRefresh);
  resolves[0]();
  await tick();
  assert.equal(reads, 2);
  let resolved = false;
  void mutationRefresh.then(() => { resolved = true; });
  await tick();
  assert.equal(resolved, false);
  resolves[1]();
  await Promise.all([poll, mutationRefresh]);
  assert.equal(reads, 2);
});
test("ordinary polls reuse an in-flight read; a later refresh reads again", async () => {
  let reads = 0;
  const refresh = createRefreshQueue(async () => { reads++; await tick(); });
  const first = refresh();
  assert.equal(refresh(), first);
  await first;
  assert.equal(reads, 1);
  await refresh();
  assert.equal(reads, 2);
});
