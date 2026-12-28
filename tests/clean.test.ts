import test from "node:test";
import assert from "node:assert/strict";
import { clean } from "../src/monitor/clean.ts";
test("an error report carries no address, phone number, token or link secret", () => {
  const token = "a1".repeat(32);
  const out = clean(`rider@example.test 03001234567 eyJhbGci.eyJzdWIi.sig_1 sb_publishable_x ${token} at https://hoplane.demangen.com/family#t=${token}`, 500);
  assert.equal(out, "[email] [number] [token] [token] [token] at https://hoplane.demangen.com/family");
});
test("an ordinary error stays readable, up to the limit", () => {
  const line = "TypeError: x is not a function (https://hoplane.demangen.com/_expo/static/js/web/entry.js:12:3456)";
  assert.equal(clean(line, 500), line);
  assert.equal(clean("abcdef", 3), "abc");
});
