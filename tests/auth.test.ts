import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parsePublicConfig,
  parseProfile,
  keepsLoadedProfile,
  canOperateDriver,
  canOperateAdmin,
  validateAccountForm,
} from "../src/auth/validation.ts";
import { memorySessionStorage } from "../src/auth/storage.ts";
import { chunkedSecureStorage } from "../src/auth/secureChunks.ts";

test("validate HTTPS and reject privileged public environment keys", () => {
  assert.ok(
    parsePublicConfig("https://test.supabase.co", "sb_publishable_a123"),
  );
  assert.equal(
    parsePublicConfig("https://test.supabase.co", "sb_secret_example"),
    null,
  );
  assert.equal(
    parsePublicConfig("http://test.supabase.co", "sb_publishable_a123"),
    null,
  );
  assert.equal(
    parsePublicConfig("https://test.supabase.co/path", "sb_publishable_a123"),
    null,
  );
  const token = (role: string) =>
    "x." + btoa(JSON.stringify({ role })).replace(/=/g, "") + ".x";
  assert.ok(parsePublicConfig("https://test.supabase.co", token("anon")));
  assert.equal(
    parsePublicConfig("https://test.supabase.co", token("service_role")),
    null,
  );
});
test("server profile role and identity only; cannot use display name as driver", () => {
  const p = parseProfile(
    { id: "p", display_name: "Marwat", role: "passenger" },
    "p",
  );
  assert.equal(canOperateDriver(p), false);
  assert.equal(canOperateAdmin(p), false);
  assert.equal(
    parseProfile({ id: "other", display_name: "Marwat", role: "admin" }, "p"),
    null,
  );
  assert.equal(
    parseProfile({ id: "p", display_name: "Marwat", role: "superadmin" }, "p"),
    null,
  );
  assert.equal(
    canOperateDriver(
      parseProfile({ id: "p", display_name: "Marwat", role: "driver" }, "p"),
    ),
    true,
  );
});
test("demo browser memory storage does not persist across instances", async () => {
  const a = memorySessionStorage(),
    b = memorySessionStorage();
  await a.setItem("session", "token");
  assert.equal(await a.getItem("session"), "token");
  assert.equal(await b.getItem("session"), null);
  await a.removeItem("session");
  assert.equal(await a.getItem("session"), null);
});
test("secure chunks round trip long Unicode, replace and sign-out", async () => {
  const store = memorySessionStorage(),
    adapter = chunkedSecureStorage(store),
    contents = "پاکستان🚎".repeat(200);
  await adapter.setItem("session", contents);
  assert.equal(await adapter.getItem("session"), contents);
  await adapter.setItem("session", "next value");
  assert.equal(await adapter.getItem("session"), "next value");
  await adapter.removeItem("session");
  assert.equal(await adapter.getItem("session"), null);
});
test("signup form does not accept invalid input", () => {
  assert.ok(validateAccountForm("invalid", "password"));
  assert.ok(validateAccountForm("a@example.com", "short"));
  assert.ok(validateAccountForm("a@example.com", "password", ""));
  assert.equal(
    validateAccountForm("a@example.com", "password", "Marwat"),
    null,
  );
});
test("interrupted secure write preserves previous session", async () => {
  const backing = memorySessionStorage();
  let rejectNextChunk = false;
  const failing = {
    ...backing,
    setItem: async (key: string, value: string) => {
      if (rejectNextChunk && key !== "session")
        throw Error("simulated secure write error");
      return backing.setItem(key, value);
    },
  };
  const store = chunkedSecureStorage(failing);
  await store.setItem("session", "original");
  rejectNextChunk = true;
  await assert.rejects(store.setItem("session", "new"));
  assert.equal(await store.getItem("session"), "original");
});
test("tab refocus keeps the open account's profile; sign-out or another account clears it", () => {
  assert.equal(keepsLoadedProfile("SIGNED_IN", "p", "p"), true);
  assert.equal(keepsLoadedProfile("USER_UPDATED", "p", "p"), true);
  assert.equal(keepsLoadedProfile("SIGNED_IN", "p", "other"), false);
  assert.equal(keepsLoadedProfile("SIGNED_IN", undefined, "p"), false);
  assert.equal(keepsLoadedProfile("SIGNED_OUT", "p", undefined), false);
  assert.equal(keepsLoadedProfile("SIGNED_OUT", "p", "p"), false);
});
test("damaged saved session is dropped so sign-in works; a locked device still reports an error", async () => {
  const backing = memorySessionStorage();
  const store = chunkedSecureStorage(backing);
  for (const damage of ["not json", "null", '{"version":1,"generation":"abc","count":2}']) {
    await backing.setItem("session", damage);
    assert.equal(await store.getItem("session"), null);
    await backing.setItem("session", damage);
    await store.setItem("session", "fresh");
    assert.equal(await store.getItem("session"), "fresh");
  }
  const locked = chunkedSecureStorage({
    ...backing,
    getItem: async () => {
      throw Error("device locked");
    },
  });
  await assert.rejects(locked.getItem("session"), /device locked/);
});
