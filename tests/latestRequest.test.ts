import test from "node:test";
import assert from "node:assert/strict";
import { createLatestRequest } from "../src/voice/latestRequest.ts";

test("a delayed AI response cannot overwrite a later edit or manual choice", async () => {
  const requests = createLatestRequest();
  let resolve!: (text: string) => void;
  const response = new Promise<string>((r) => { resolve = r; });
  const ticket = requests.begin();
  let chosen = "";
  const request = response.then((text) => {
    if (requests.isCurrent(ticket)) chosen = text;
  });
  requests.invalidate();
  chosen = "My newer manual destination";
  resolve("Older AI suggestion");
  await request;
  assert.equal(chosen, "My newer manual destination");
});
test("only current extraction survives close, account change, or superseding requests", () => {
  const requests = createLatestRequest();
  const first = requests.begin();
  const second = requests.begin();
  assert(!requests.isCurrent(first));
  assert(requests.isCurrent(second));
  requests.invalidate();
  assert(!requests.isCurrent(second));
  assert(requests.isCurrent(requests.begin()));
});
