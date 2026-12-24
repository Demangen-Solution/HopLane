import test from "node:test";
import assert from "node:assert/strict";
import {
  renewTrackingAuth,
  withRenewedAuth,
  type SessionSource,
} from "../src/tracking/renewAuth.ts";
import { endsShift, RpcError, type TrackingAuth } from "../src/tracking/rpc.ts";
const owner = "00000000-0000-0000-0000-000000000001";
const auth = { url: "https://p.test", publicKey: "public", accessToken: "old" };
const session = (token: string, id = owner) => ({
  data: { session: { access_token: token, user: { id } } },
  error: null,
});
const failed = (error: object) => ({ data: { session: null }, error });
const source = (
  get: Awaited<ReturnType<SessionSource["getSession"]>>,
  refresh = get,
): SessionSource => ({
  getSession: async () => get,
  refreshSession: async () => refresh,
});
test("a backgrounded shift publishes with the renewed token", async () => {
  const used: string[] = [];
  const sent = await withRenewedAuth(auth, owner, source(session("new")), async (a) => {
    used.push(a.accessToken);
    return true;
  });
  assert.deepEqual(used, ["new"]);
  assert.equal(sent.auth.accessToken, "new");
});
test("an expired token is renewed once and the same position is sent again", async () => {
  const used: string[] = [];
  const send = async (a: TrackingAuth) => {
    used.push(a.accessToken);
    if (a.accessToken !== "new") throw new RpcError(401);
    return true;
  };
  const sent = await withRenewedAuth(auth, owner, source(session("old"), session("new")), send);
  assert.deepEqual(used, ["old", "new"]);
  assert.equal(sent.auth.accessToken, "new");
});
test("no connection during renewal keeps the shift; a refused renewal ends it", async () => {
  const expired = async () => {
    throw new RpcError(401);
  };
  const outcome = (error: object) =>
    withRenewedAuth(auth, owner, source(session("old"), failed(error)), expired).then(
      () => assert.fail("must not publish"),
      (e: unknown) => endsShift(e),
    );
  assert.equal(await outcome({ name: "AuthRetryableFetchError", status: 0 }), false);
  assert.equal(await outcome({ name: "AuthApiError", status: 503 }), false);
  assert.equal(await outcome({ name: "AuthApiError", status: 400 }), true);
});
test("another account's session is never used for this shift; a hung renewal times out", async () => {
  const other = session("theirs", "00000000-0000-0000-0000-000000000002");
  assert.deepEqual(await renewTrackingAuth(auth, owner, source(other), false), { status: "lost" });
  const used: string[] = [];
  await withRenewedAuth(auth, owner, source(other), async (a) => used.push(a.accessToken));
  assert.deepEqual(used, ["old"]);
  const hung: SessionSource = {
    getSession: () => new Promise(() => {}),
    refreshSession: () => new Promise(() => {}),
  };
  assert.deepEqual(await renewTrackingAuth(auth, owner, hung, true, 5), { status: "retry" });
});
