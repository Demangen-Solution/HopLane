import test from "node:test";
import assert from "node:assert/strict";
import { offerAndroidApp } from "../src/ui/installState.ts";
const day = 86400000;
const base = { userAgent: "Mozilla/5.0 (Linux; Android 14) Chrome/140 Mobile", installed: false, dismissedAt: 0, now: 100 * day };
test("the Android app is offered on Android only", () => {
  assert.equal(offerAndroidApp(base), true);
  assert.equal(offerAndroidApp({ ...base, userAgent: "iPhone OS 18 Safari" }), false);
  assert.equal(offerAndroidApp({ ...base, userAgent: "Windows NT 10.0" }), false);
  assert.equal(offerAndroidApp({ ...base, installed: true }), false);
});
test("closing the banner keeps it away for three days", () => {
  assert.equal(offerAndroidApp({ ...base, dismissedAt: 98 * day }), false);
  assert.equal(offerAndroidApp({ ...base, dismissedAt: 96 * day }), true);
});
