import test from "node:test";
import assert from "node:assert/strict";
import { deleteAccount, type DeleteClient } from "../src/auth/deleteAccount.ts";
type Failure = { message: string; code?: string } | null;
function setup(options: { signIn?: Failure; rpc?: Failure | Error; signOut?: Error } = {}) {
  const steps: string[] = [];
  const client: DeleteClient = {
    auth: {
      async signInWithPassword() { steps.push("password"); return { error: options.signIn ?? null }; },
      async signOut() { steps.push("signout"); if (options.signOut) throw options.signOut; return { error: null }; },
    },
    async rpc(name) { steps.push(name); if (options.rpc instanceof Error) throw options.rpc; return { error: options.rpc ?? null }; },
  };
  return { steps, run: () => deleteAccount(client, "a@example.test", "password", async () => { steps.push("stop"); }) };
}
test("deletes only after the password check, and stops tracking first", async () => {
  const s = setup();
  assert.equal(await s.run(), "deleted");
  assert.deepEqual(s.steps, ["password", "stop", "delete_my_account", "signout"]);
});
test("a wrong password or a failed check deletes nothing", async () => {
  const wrong = setup({ signIn: { message: "Invalid login credentials", code: "invalid_credentials" } });
  assert.equal(await wrong.run(), "wrong_password");
  assert.deepEqual(wrong.steps, ["password"]);
  const offline = setup({ signIn: { message: "Failed to fetch" } });
  assert.equal(await offline.run(), "refused");
  assert.deepEqual(offline.steps, ["password"]);
});
test("a database refusal keeps the session; a lost answer is not called a refusal", async () => {
  const admin = setup({ rpc: { message: "last admin", code: "P0001" } });
  assert.equal(await admin.run(), "last_admin");
  assert(!admin.steps.includes("signout"));
  assert.equal(await setup({ rpc: { message: "denied", code: "42501" } }).run(), "refused");
  assert.equal(await setup({ rpc: { message: "TypeError: Failed to fetch", code: "" } }).run(), "unconfirmed");
  assert.equal(await setup({ rpc: new Error("network") }).run(), "unconfirmed");
});
test("a sign-out failure after deletion still reports deletion", async () => {
  assert.equal(await setup({ signOut: new Error("network") }).run(), "deleted");
});
