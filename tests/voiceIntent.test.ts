import test from "node:test";
import assert from "node:assert/strict";
import {
  validateIntent,
  validateTranscript,
} from "../supabase/functions/_shared/voiceIntent.ts";
import { createHandler } from "../supabase/functions/voice-intent/handler.ts";
const transcript = "مجھے لانڈھی بریانی کے پاس جانا ہے، 150 روپے، 30 منٹ، جلدی";
const suggestion = {
  destinationText: "لانڈھی بریانی کے پاس",
  budgetPkr: 150,
  budgetEvidence: "150 روپے",
  maxMinutes: 30,
  timeEvidence: "30 منٹ",
  preference: "fastest",
  preferenceEvidence: "جلدی",
};
test("strict transcript-grounded extraction accepts Urdu and rejects hallucinated or extra keys", () => {
  assert.deepEqual(validateIntent(suggestion, transcript), suggestion);
  assert.throws(() =>
    validateIntent(
      { ...suggestion, destinationText: "Karachi Airport" },
      transcript,
    ),
  );
  assert.throws(() =>
    validateIntent({ ...suggestion, route: "R1" }, transcript),
  );
  assert.throws(() =>
    validateIntent({ ...suggestion, budgetPkr: -1 }, transcript),
  );
  assert.throws(() =>
    validateIntent({ ...suggestion, maxMinutes: 2.5 }, transcript),
  );
  assert.throws(() =>
    validateIntent({ ...suggestion, preference: "bus" }, transcript),
  );
  assert.throws(() =>
    validateIntent({ ...suggestion, timeEvidence: null }, transcript),
  );
  assert.throws(() => validateTranscript("x".repeat(1001)));
});
const config = {
  provider:"gemini",
  supabaseUrl: "https://project.test",
  supabaseKey: "public",
  geminiKey: "server-secret",
  geminiModel: "gemini-test",
  allowedOrigins: ["https://hoplane.test"],
};
function post(
  token = "Bearer test-token",
  body = JSON.stringify({ transcript }),
  origin = "https://hoplane.test",
) {
  return new Request("https://project.test/functions/v1/voice-intent", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: token,
      Origin: origin,
    },
    body,
  });
}
test("authenticated extraction passes only transcript to Gemini and always requires confirmation", async () => {
  let calls = 0;
  const transport: typeof fetch = async (url, init) => {
    calls++;
    const headers = new Headers(init?.headers);
    if (calls === 1) {
      assert.equal(String(url), "https://project.test/auth/v1/user");
      assert.equal(headers.get("Authorization"), "Bearer test-token");
      return Response.json({ id: "user-1" });
    }
    assert.equal(headers.get("Authorization"), null);
    assert.equal(headers.get("x-goog-api-key"), "server-secret");
    assert(!String(init?.body).includes("test-token"));
    assert(!String(init?.body).includes("user-1"));
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: JSON.stringify(suggestion) }] },
        },
      ],
    });
  };
  const handler = createHandler(config, transport);
  const res = await handler(post());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), {
    intent: suggestion,
    requiresConfirmation: true,
  });
  assert.equal(calls, 2);
});
test("unsupported origins, malformed or oversized bodies and missing bearer never contact provider", async () => {
  let count = 0;
  const h = createHandler(config, async () => {
    count++;
    return Response.json({});
  });
  assert.equal((await h(post("", "{}"))).status, 401);
  assert.equal(
    (await h(post("Bearer x", "{}", "https://evil.test"))).status,
    403,
  );
  assert.equal(
    (await h(post("Bearer x", JSON.stringify({ transcript, extra: true }))))
      .status,
    400,
  );
  assert.equal(
    (
      await h(
        post("Bearer x", JSON.stringify({ transcript: "x".repeat(9000) })),
      )
    ).status,
    413,
  );
  assert.equal(count, 0);
});
test("auth failure is fail-closed and rate limit blocks additional model calls", async () => {
  let calls = 0;
  let fail = true;
  const h = createHandler(config, async (url) => {
    if (String(url).endsWith("/user"))
      return Response.json(fail ? {} : { id: "user-1" }, {
        status: fail ? 401 : 200,
      });
    calls++;
    return Response.json({
      candidates: [
        {
          finishReason: "STOP",
          content: { parts: [{ text: JSON.stringify(suggestion) }] },
        },
      ],
    });
  });
  assert.equal((await h(post())).status, 401);
  assert.equal(calls, 0);
  fail = false;
  for (let i = 0; i < 5; i++) assert.equal((await h(post())).status, 200);
  assert.equal((await h(post())).status, 429);
  assert.equal(calls, 5);
});
test("missing configuration and unsafe model output use manual fallback", async () => {
  assert.equal(
    (
      await createHandler({ ...config, geminiKey: "" }, async () => {
        throw Error();
      })(post())
    ).status,
    503,
  );
  const h = createHandler(config, async (url) =>
    String(url).endsWith("/user")
      ? Response.json({ id: "user-1" })
      : Response.json({
          candidates: [
            {
              finishReason: "STOP",
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      ...suggestion,
                      destinationText: "Airport",
                    }),
                  },
                ],
              },
            },
          ],
        }),
  );
  assert.equal((await h(post())).status, 502);
});

test("client sends only authenticated transcript and rejects an unconfirmed response", async () => {
  const { requestVoiceIntent } = await import("../src/voice/requestIntent.ts");
  const settings = {
    supabaseUrl: "https://project.test",
    publicKey: "public",
    userAccessToken: "session",
  };
  const transport: typeof fetch = async (url, init) => {
    assert.equal(String(url), "https://project.test/functions/v1/voice-intent");
    assert.equal(
      new Headers(init?.headers).get("Authorization"),
      "Bearer session",
    );
    assert.equal(init?.redirect, "error");
    assert.deepEqual(JSON.parse(String(init?.body)), { transcript });
    return Response.json({ intent: suggestion, requiresConfirmation: true });
  };
  assert.deepEqual(
    await requestVoiceIntent(settings, transcript, transport),
    suggestion,
  );
  await assert.rejects(() =>
    requestVoiceIntent(
      { ...settings, supabaseUrl: "http://project.test" },
      transcript,
      transport,
    ),
  );
  await assert.rejects(() =>
    requestVoiceIntent(settings, transcript, async () =>
      Response.json({ intent: suggestion, requiresConfirmation: false }),
    ),
  );
});
