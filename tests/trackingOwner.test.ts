import test from "node:test";
import assert from "node:assert/strict";
import { trackingOwnerMatches } from "../src/tracking/position.ts";
const owner = "00000000-0000-0000-0000-000000000001";
const other = "00000000-0000-0000-0000-000000000002";
test("a cold-start token refresh cannot take ownership of another driver's stored shift", () => {
  assert(trackingOwnerMatches(owner, owner));
  assert(!trackingOwnerMatches(owner, other));
  assert(!trackingOwnerMatches(undefined, owner));
  assert(!trackingOwnerMatches(owner, undefined));
  assert(!trackingOwnerMatches("invalid", "invalid"));
});
