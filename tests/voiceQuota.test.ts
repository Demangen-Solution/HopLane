import test from "node:test";
import assert from "node:assert/strict";
import { createHandler } from "../supabase/functions/voice-intent/handler.ts";
import { createAudioHandler } from "../supabase/functions/voice-transcribe/handler.ts";
const config = {
  provider: "openai",
  supabaseUrl: "https://project.test",
  supabaseKey: "public",
  openaiKey: "mock-secret",
  openaiModel: "mock-model",
  allowedOrigins: [],
};
const text = () =>
  new Request("https://project.test", {
    method: "POST",
    headers: { Authorization: "Bearer user-jwt", "Content-Type": "application/json" },
    body: JSON.stringify({ transcript: "Landhi jaana hai" }),
  });
const recording = () =>
  new Request("https://project.test", {
    method: "POST",
    headers: {
      Authorization: "Bearer user-jwt",
      "Content-Type": "audio/aac",
      "X-Recording-Consent": "confirmed",
    },
    body: Uint8Array.from([255, 241, 96, 64, 1, 31, 252, 90]),
  });
test("a spent or unreachable shared allowance never reaches the paid provider", async () => {
  for (const [answer, status] of [
    [() => Response.json(false), 429],
    [() => new Response(null, { status: 500 }), 503],
    [() => Response.json({ allowed: true }), 503],
    [() => { throw Error("offline"); }, 503],
  ] as [() => Response, number][]) {
    const kinds: string[] = [];
    const transport: typeof fetch = async (url, init) => {
      if (String(url).endsWith("/auth/v1/user")) return Response.json({ id: "uid" });
      assert.equal(String(url), "https://project.test/rest/v1/rpc/consume_voice_quota");
      assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer user-jwt");
      kinds.push(JSON.parse(String(init?.body)).p_kind);
      return answer();
    };
    assert.equal((await createHandler(config, transport)(text())).status, status);
    assert.equal((await createAudioHandler(config, transport)(recording())).status, status);
    assert.deepEqual(kinds, ["intent", "audio"]);
  }
});
