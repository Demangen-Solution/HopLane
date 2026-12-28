import test from "node:test";
import assert from "node:assert/strict";
import { passwordReset, readCode, type RecoveryClient } from "../src/auth/recovery.ts";
type Failure = { message: string; code?: string; status?: number } | null;
function setup(options: { verify?: Failure[]; update?: Failure[]; signOut?: Error } = {}) {
  const steps: string[] = [];
  const client: RecoveryClient = {
    auth: {
      async verifyOtp({ token }) { steps.push("verify " + token); return { error: options.verify?.shift() ?? null }; },
      async updateUser() { steps.push("update"); return { error: options.update?.shift() ?? null }; },
      async signOut({ scope }) { steps.push("signout " + scope); if (options.signOut) throw options.signOut; return { error: null }; },
    },
  };
  return { steps, reset: passwordReset(client) };
}
test("a code is digits only, however it was pasted", () => {
  assert.equal(readCode(" 123 456 "), "123456");
  assert.equal(readCode("1234-5678"), "12345678");
  for (const bad of ["", "12345", "12345678901", "12345a"]) assert.equal(readCode(bad), null);
});
test("changes the password, then ends every other session", async () => {
  const s = setup();
  assert.equal(await s.reset("a@example.test", "123456", "new-password"), "changed");
  assert.deepEqual(s.steps, ["verify 123456", "update", "signout global"]);
});
test("a wrong or old code changes nothing", async () => {
  const s = setup({ verify: [{ message: "expired", code: "otp_expired", status: 403 }] });
  assert.equal(await s.reset("a@example.test", "123456", "new-password"), "wrong_code");
  assert.deepEqual(s.steps, ["verify 123456"]);
});
test("a refused password can be corrected without a new code", async () => {
  const s = setup({ update: [{ message: "weak", code: "weak_password", status: 422 }] });
  assert.equal(await s.reset("a@example.test", "123456", "password"), "weak_password");
  assert.equal(await s.reset("a@example.test", "123456", "better-password"), "changed");
  assert.deepEqual(s.steps, ["verify 123456", "update", "update", "signout global"]);
});
test("another email or code is always checked again", async () => {
  const s = setup({ update: [{ message: "weak", code: "weak_password" }] });
  await s.reset("a@example.test", "123456", "password");
  await s.reset("b@example.test", "123456", "better-password");
  assert.equal(s.steps.filter((x) => x.startsWith("verify")).length, 2);
});
test("limits, lost connections and an unchanged password are told apart", async () => {
  assert.equal(await setup({ verify: [{ message: "slow down", status: 429 }] }).reset("a@example.test", "123456", "new-password"), "too_many");
  assert.equal(await setup({ verify: [{ message: "Failed to fetch", status: 0 }] }).reset("a@example.test", "123456", "new-password"), "refused");
  assert.equal(await setup({ update: [{ message: "same", code: "same_password" }] }).reset("a@example.test", "123456", "new-password"), "changed");
  assert.equal(await setup({ signOut: new Error("network") }).reset("a@example.test", "123456", "new-password"), "changed");
});
