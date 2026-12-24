import { test } from "node:test";
import assert from "node:assert/strict";
import { trackingRpc, RpcError, endsShift } from "../src/tracking/rpc.ts";
const config = {
  url: "https://example.supabase.co",
  publicKey: "test-key",
  accessToken: "test-token",
};
test("RPC sends shift-bound payload and rejects insecure URL", async () => {
  let captured: { url: string; init: RequestInit } | undefined;
  const old = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    captured = { url: String(input), init: init ?? {} };
    return new Response("true", { status: 200 });
  };
  try {
    assert.equal(
      await trackingRpc(config, "publish_vehicle_position", {
        p_shift: "shift",
      }),
      true,
    );
    assert.equal(
      captured?.url,
      "https://example.supabase.co/rest/v1/rpc/publish_vehicle_position",
    );
    assert.equal(
      (captured?.init.headers as Record<string, string>).Authorization,
      "Bearer test-token",
    );
    assert.deepEqual(JSON.parse(String(captured?.init.body)), {
      p_shift: "shift",
    });
    await assert.rejects(
      trackingRpc(
        { ...config, url: "http://example.supabase.co" },
        "stop_bus_shift",
        { p_shift: "shift" },
      ),
      /Invalid tracking/,
    );
  } finally {
    globalThis.fetch = old;
  }
});
test("API failures surface sanitized status", async () => {
  const old = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response("private diagnostics", { status: 401 });
  try {
    await assert.rejects(
      trackingRpc(config, "stop_bus_shift", { p_shift: "shift" }),
      (e: unknown) =>
        e instanceof RpcError &&
        e.status === 401 &&
        !e.message.includes("private diagnostics"),
    );
  } finally {
    globalThis.fetch = old;
  }
});

test("lease uses exact confirmed server expiry", async () => {
  const old = globalThis.fetch;
  const id = "00000000-0000-0000-0000-000000000001";
  let ended: string | null = null;
  const expires_at = new Date(200000).toISOString();
  globalThis.fetch = async () => Response.json([{ id, expires_at, ended_at: ended }]);
  try {
    const { readShiftLease } = await import("../src/tracking/rpc.ts");
    assert.deepEqual(await readShiftLease(config, id, 100000), {
      id,
      expiresAt: 200000,
    });
    await assert.rejects(
      readShiftLease(config, id, 200001),
      /lease not confirmed/,
    );
    ended = expires_at;
    await assert.rejects(
      readShiftLease(config, id, 100000),
      /lease not confirmed/,
    );
  } finally {
    globalThis.fetch = old;
  }
});
test("one rejected GPS sample keeps the shift; lost authorization ends it", async () => {
  const old = globalThis.fetch;
  const failure = async (status: number, message: string) => {
    globalThis.fetch = async () => Response.json({ code: "P0001", message }, { status });
    try {
      await trackingRpc(config, "publish_vehicle_position", { p_shift: "shift" });
    } catch (e) {
      return e;
    }
    assert.fail("request should fail");
  };
  try {
    // Exact texts raised by migration 002 publish_vehicle_position.
    const stale = await failure(400, "invalid or stale position");
    assert.equal(endsShift(stale), false);
    assert(stale instanceof RpcError && stale.invalidPosition);
    assert(!stale.message.includes("stale"));
    assert.equal(endsShift(await failure(400, "active assigned shift required")), true);
    for (const status of [401, 403, 404])
      assert.equal(endsShift(await failure(status, "invalid or stale position")), true);
    assert.equal(endsShift(await failure(503, "down")), false);
    assert.equal(endsShift(new TypeError("network")), false);
  } finally {
    globalThis.fetch = old;
  }
});
test("an already open shift is reported as such, without server text", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json({ message: "already on shift" }, { status: 400 });
  try {
    await assert.rejects(
      trackingRpc(
        { url: "https://p.test", publicKey: "k", accessToken: "t" },
        "start_bus_shift",
        {},
      ),
      (e: unknown) =>
        e instanceof RpcError &&
        e.alreadyOnShift &&
        !e.message.includes("shift"),
    );
  } finally {
    globalThis.fetch = original;
  }
});
