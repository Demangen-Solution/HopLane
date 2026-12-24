import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../supabase/functions/voice-intent/handler.ts";

const said = "Take me to Dummy Colony";
async function run(provider: () => Response) {
  const lines: string[] = [];
  const original = console.error;
  console.error = (...parts: unknown[]) => void lines.push(parts.join(" "));
  try {
    const handler = createHandler(
      { supabaseUrl: "https://db.example.test", supabaseKey: "k", allowedOrigins: [], provider: "openrouter", openrouterKey: "sk-or-secret", openrouterModel: "a/b" },
      (async (url: string) =>
        url.endsWith("/user") ? Response.json({ id: "rider" }) : url.includes("/rpc/") ? Response.json(true) : provider()) as typeof fetch,
    );
    const response = await handler(
      new Request("https://fn.example.test", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer t" }, body: JSON.stringify({ transcript: said }) }),
    );
    return { status: response.status, body: await response.text(), log: lines.join("\n") };
  } finally {
    console.error = original;
  }
}

test("a refused provider call is explained in the server log, not to the person", async () => {
  const { status, body, log } = await run(() => Response.json({ error: { message: "No credit for sk-or-secret" } }, { status: 402 }));
  assert.equal(status, 502);
  assert.equal(log, "voice-intent: openrouter replied 402: No credit for [key]");
  assert.doesNotMatch(body, /402|credit/);
});

test("the log never repeats what the person said", async () => {
  const { status, log } = await run(() =>
    Response.json({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: said } }] }),
  );
  assert.equal(status, 502);
  assert.equal(log, "voice-intent: output was not JSON");
});
