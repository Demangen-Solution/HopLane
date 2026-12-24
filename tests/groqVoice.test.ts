import test from "node:test";
import assert from "node:assert/strict";
import { providerError } from "../supabase/functions/_shared/aiProvider.ts";
import { createAudioHandler, createHandler } from "./support/voice.ts";
const config = { provider: "groq", supabaseUrl: "https://project.test", supabaseKey: "public", groqKey: "mock-secret", groqModel: "openai/gpt-oss-120b", allowedOrigins: [] };
const transcript = "مجھے صدر جانا ہے، ڈیڑھ سو روپے";
const intent = { destinationText: "صدر", budgetPkr: 150, budgetEvidence: "ڈیڑھ سو روپے", maxMinutes: null, timeEvidence: null, preference: null, preferenceEvidence: null };
const ask = () => new Request("https://project.test", { method: "POST", headers: { Authorization: "Bearer user-token", "Content-Type": "application/json" }, body: JSON.stringify({ transcript }) });
// One second of silence framed as mono AAC-LC, enough for the size and format checks.
const frame = Uint8Array.from([255, 241, 88, 64, 1, 31, 252, 0]);
const recording = () => new Request("https://project.test", { method: "POST", headers: { Authorization: "Bearer user-token", "Content-Type": "audio/aac", "X-Recording-Consent": "confirmed" }, body: frame });
test("Groq gets only the words, with its own key, and a strict answer format", async () => {
  const h = createHandler(config, async (url, init) => {
    if (String(url).endsWith("/user")) return Response.json({ id: "user-1" });
    assert.equal(String(url), "https://api.groq.com/openai/v1/chat/completions");
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer mock-secret");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, "openai/gpt-oss-120b");
    assert.equal(body.response_format.json_schema.strict, true);
    assert.equal(body.provider, undefined);
    assert.doesNotMatch(String(init?.body), /user-token|user-1/);
    return Response.json({ choices: [{ finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(intent) } }] });
  });
  const res = await h(ask());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { intent, requiresConfirmation: true });
  assert.equal((await createHandler({ ...config, groqKey: "" }, async () => { throw Error(); })(ask())).status, 503);
});
test("Groq transcribes a confirmed recording as Urdu", async () => {
  const h = createAudioHandler({ ...config, groqModel: "whisper-large-v3" }, async (url, init) => {
    if (String(url).endsWith("/user")) return Response.json({ id: "user-1" });
    assert.equal(String(url), "https://api.groq.com/openai/v1/audio/transcriptions");
    assert.equal(new Headers(init?.headers).get("Authorization"), "Bearer mock-secret");
    const form = init?.body as FormData;
    assert.equal(form.get("model"), "whisper-large-v3");
    assert.equal(form.get("language"), "ur");
    assert.equal((form.get("file") as File).name, "recording.m4a");
    return Response.json({ text: "صدر", x_groq: { id: "req" } });
  });
  const res = await h(recording());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { transcript: "صدر", requiresConfirmation: true });
});
test("a Groq key in an error never reaches the log", async () => {
  const error = await providerError("groq", Response.json({ error: { message: "Invalid key gsk_abc123" } }, { status: 401 }));
  assert.equal(error.message, "groq replied 401: Invalid key [key]");
});
